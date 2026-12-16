import { dispatch, canRetryHistory } from "@/server/controls";
import { dailyHeader } from "@/server/daily-target";
import { recordRisk } from "@/server/risk-log";
import { foreignExecution } from "@/db/bootstrap";
import { authenticateMt5 } from "@/server/mt5-connections";
import { recordMt5Levels } from "@/server/mt5-levels";
import { mt5Utc } from "@/server/mt5-time";
import { eq, sql } from "drizzle-orm";
import { validateMt5Snapshot } from "@/server/mt5-snapshot";
import { mapMt5Deals } from "@/server/mt5-deals";
import { accounts, db } from "@/db";
import { bad, handler, ok, requireValue } from "@/server/api";
import { executionProblem, insertExecutions, listExecutions } from "@/server/executions";

export const runtime = "nodejs";

// Dedicated account binding; never accept a journal account ID from the EA.
export const POST = handler(
  async (request: Request) => {
    const binding = authenticateMt5(request.headers.get("authorization"));
    if (!binding) return bad("Unauthorized", 401);
    const { accountId, login, server, offset, zone } = binding;
    let requested = false;
    const reply = (result: unknown) => {
      const row = db.$client
        .prepare("select config from risk_state where account=?")
        .get(accountId) as { config: string | null } | undefined;
      const config = row?.config ? JSON.parse(row.config) : null;
      const d = dispatch(binding, body.snapshot);
      return ok(result, {
        headers: {
          ...(requested ? { "X-Journal-History": "full" } : {}),
          "X-Journal-Command": d.command,
          "X-Journal-Session": d.auto && config ? dailyHeader(config, binding, Date.now()) : "0",
        },
      });
    };
    const account = db.select().from(accounts).where(eq(accounts.id, accountId)).get();
    requireValue(
      account && !account.archivedAt && account.kind === "import",
      "Use a dedicated active import account.",
    );
    const reader = request.body?.getReader();
    if (!reader) return bad("Missing body");
    const decoder = new TextDecoder();
    let raw = "",
      size = 0;
    for (;;) {
      const chunk = await reader.read();
      if (chunk.done) break;
      size += chunk.value.byteLength;
      if (size > 8_000_000) {
        await reader.cancel();
        return bad("History exceeds size limit", 413);
      }
      raw += decoder.decode(chunk.value, { stream: true });
    }
    raw += decoder.decode();
    requireValue(raw.length <= 8_000_000, "History exceeds size limit.");
    let body: any;
    try {
      body = JSON.parse(raw);
    } catch {
      return bad("Invalid JSON");
    }
    if (authenticateMt5(request.headers.get("authorization"))?.accountId !== accountId)
      return bad("Unauthorized", 401);
    requireValue(
      body && body.login === login && body.server === server && body.currency === account.currency,
      "MT5 account identity or currency mismatch.",
    );
    requireValue(
      Array.isArray(body.deals) && body.deals.length <= 20000,
      "Invalid or oversized deal history.",
    );
    const fresh = db.select().from(accounts).where(eq(accounts.id, accountId)).get();
    requireValue(
      fresh && fresh.kind === "import" && !fresh.archivedAt && fresh.currency === body.currency,
      "Account changed during sync.",
    );
    requireValue(
      body.mode === undefined || body.mode === "snapshot" || body.mode === "incremental",
      "Unknown sync mode.",
    );
    // An EA receiving a non-200 response retries with full history. Never acknowledge
    // a partial reading after downtime or dispatch commands from that reading.
    if (body.mode && body.snapshot !== undefined) {
      const incoming = validateMt5Snapshot(body.snapshot);
      requested = !!db.$client
        .prepare("SELECT 1 FROM mt5_history_requests WHERE account=?")
        .get(accountId);
      // Legacy clients retry after five seconds. Never deliberately interrupt
      // an armed session or an outstanding command for a dashboard refresh.
      if (
        requested &&
        request.headers.get("x-journal-history") !== "pull" &&
        canRetryHistory(binding)
      )
        return bad("Full MT5 history requested.", 409);
      const state = db.$client
        .prepare("SELECT full_sync FROM risk_state WHERE account=?")
        .get(accountId) as { full_sync: number | null } | undefined;
      const now = Date.now();
      const gap = now - Date.parse(fresh.lastSyncAt ?? "");
      const previous = fresh.snapshotJson && JSON.parse(fresh.snapshotJson);
      const exposure = (s: typeof incoming) =>
        s.positions
          .map((p) => [p.id, p.side, p.quantity, p.entry].join(":"))
          .sort()
          .join("|");
      if (
        !state?.full_sync ||
        state.full_sync < now - process.uptime() * 1000 ||
        !Number.isFinite(gap) ||
        gap < 0 ||
        gap > 30000 ||
        !previous ||
        (body.deals.length === 0 &&
          (incoming.balance !== previous.balance || exposure(incoming) !== exposure(previous)))
      ) {
        return bad("Full MT5 history required. Retry with all deals.", 409);
      }
    }
    // Snapshot-only heartbeat does not modify execution history.
    if (body.mode === "snapshot") {
      requireValue(body.deals.length === 0 && body.snapshot !== undefined, "Invalid heartbeat.");
      const snapshot = validateMt5Snapshot(body.snapshot);
      db.transaction(() => {
        const mixed = db.get(
          sql`SELECT 1 FROM executions WHERE account_id=${accountId} AND (${sql.raw(foreignExecution)}) LIMIT 1`,
        );
        requireValue(!mixed, "Use a new account; do not mix imports.");
        recordMt5Levels(accountId, snapshot, new Date(Date.now()).toISOString());
        recordRisk(accountId, snapshot, false, Date.now(), true);
        db.update(accounts)
          .set({
            snapshotJson: JSON.stringify(snapshot),
            lastSyncAt: new Date(Date.now()).toISOString(),
          })
          .where(eq(accounts.id, accountId))
          .run();
      });
      return reply({ heartbeat: true });
    }
    const incremental = body.mode === "incremental";
    const existing = listExecutions(accountId).map((e) => {
      const meta = e.importMetadataJson && JSON.parse(e.importMetadataJson);
      requireValue(
        e.source === "sync" && typeof meta?.group === "string" && meta.group.startsWith("mt5-ea:"),
        "Use a new account; do not mix imports.",
      );
      return { ...e, meta };
    });
    const known = new Map(existing.map((e) => [e.meta.id, e]));
    requireValue(
      known.size === existing.length,
      "Duplicate stored tickets. Reconcile before continuing.",
    );
    const seeds = new Map<string, { group: string; symbol: string; quantity: number }>();
    if (incremental)
      for (const e of existing) {
        const group = e.meta.group;
        const seed = seeds.get(group) ?? { group, symbol: e.symbol, quantity: 0 };
        seed.quantity += e.quantity * (e.side === "buy" ? 1 : -1);
        seeds.set(group, seed);
      }
    // Round-off after fractional closes must not create a phantom position.
    for (const seed of seeds.values()) if (Math.abs(seed.quantity) < 1e-9) seed.quantity = 0;
    const overlaps = new Set<string>();
    // Incremental batches must contain only new tickets; retries fall back to full reconciliation.
    const pending = incremental
      ? body.deals.filter((d: any) => {
          const old = known.get(d?.ticket);
          if (!old) return true;
          requireValue(!overlaps.has(d.ticket), "Duplicate ticket in payload.");
          overlaps.add(d.ticket);
          const meta = old.meta;
          requireValue(
            (d.entry === "in" || d.entry === "out" || d.entry === "inout" || d.entry === "outby") &&
              Number.isFinite(d.profit) &&
              d.symbol === old.symbol &&
              d.side === old.side &&
              d.volume === old.quantity &&
              d.price === old.price &&
              d.fee === old.fee &&
              d.position === meta.group.slice("mt5-ea:".length) &&
              mt5Utc(d.time, offset, zone) === Date.parse(old.executedAt) &&
              (d.entry === "in" ? undefined : d.profit) === meta.reportedGrossPnl,
            "Changed overlap: retry full history.",
          );
          return false;
        })
      : body.deals;
    const rows = mapMt5Deals(pending, offset, incremental ? [...seeds.values()] : [], zone);
    if (incremental) {
      const latest = existing.reduce((max, e) => Math.max(max, Date.parse(e.executedAt)), 0);
      requireValue(
        rows.every((e) => Date.parse(e.executedAt) > latest),
        "Backdated execution: retry with full history.",
      );
    }
    for (const row of rows) requireValue(!executionProblem(row, "sync"), "Invalid execution.");
    const snapshot = body.snapshot === undefined ? undefined : validateMt5Snapshot(body.snapshot);
    // Reject corrections or missing previously synced tickets rather than duplicating them.
    const byId = new Map(rows.map((r) => [r.importMetadata!.id, r]));
    for (const old of incremental ? [] : existing) {
      const meta = old.meta;
      const row = byId.get(meta.id);
      requireValue(
        row &&
          row.symbol === old.symbol &&
          row.side === old.side &&
          row.quantity === old.quantity &&
          row.price === old.price &&
          row.fee === old.fee &&
          row.executedAt === old.executedAt &&
          row.importMetadata!.group === meta.group &&
          row.importMetadata!.order === meta.order &&
          row.importMetadata!.reportedGrossPnl === meta.reportedGrossPnl,
        "Previously synced history changed or is missing; reconcile before continuing.",
      );
    }
    return db.transaction(() => {
      // A newer EA can supply the missing breakdown for already reconciled tickets.
      // Never change the combined fee used for trade P&L.
      const backfill = db.$client.prepare(
        "update executions set import_metadata_json=json_set(import_metadata_json,'$.commissionPaid',?) where account_id=? and id=?",
      );
      for (const d of body.deals) {
        const previous = known.get(d.ticket);
        if (!previous || d.commissionPaid === undefined) continue;
        requireValue(
          Number.isFinite(d.commissionPaid) && d.commissionPaid >= 0,
          "Invalid commission.",
        );
        if (previous.meta.commissionPaid === undefined)
          backfill.run(d.commissionPaid, accountId, previous.id);
        else
          requireValue(
            previous.meta.commissionPaid === d.commissionPaid,
            "Previously synced commission changed.",
          );
      }
      const result = insertExecutions(
        accountId,
        incremental ? rows : rows.filter((r) => !known.has(r.importMetadata!.id)),
        "sync",
        undefined,
        { preserveFees: true },
      );
      requireValue(result.skipped === 0 && result.duplicates === 0, "Incomplete execution import.");
      if (snapshot) {
        recordMt5Levels(accountId, snapshot, new Date(Date.now()).toISOString());
        recordRisk(accountId, snapshot, !incremental);
        if (!incremental)
          db.$client.prepare("DELETE FROM mt5_history_requests WHERE account=?").run(accountId);
      }
      db.$client
        .prepare("UPDATE risk_state SET revision=max(coalesce(revision,0)+1,?) WHERE account=?")
        .run(Date.now(), accountId);
      db.update(accounts)
        .set({
          lastSyncAt: new Date(Date.now()).toISOString(),
          ...(snapshot ? { snapshotJson: JSON.stringify(snapshot) } : {}),
        })
        .where(eq(accounts.id, accountId))
        .run();
      return reply(result);
    });
  },
  { public: true },
);
