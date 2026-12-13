import { authenticateMt5 } from "@/server/mt5-connections";
import { recordMt5Levels } from "@/server/mt5-levels";
import { mt5Utc } from "@/server/mt5-time";
import { eq } from "drizzle-orm";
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
    let body;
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
      fresh && !fresh.archivedAt && fresh.currency === body.currency,
      "Account changed during sync.",
    );
    requireValue(
      body.mode === undefined || body.mode === "snapshot" || body.mode === "incremental",
      "Unknown sync mode.",
    );
    const existing = listExecutions(accountId);
    requireValue(
      existing.every(
        (r) =>
          r.source === "sync" &&
          r.importMetadataJson &&
          JSON.parse(r.importMetadataJson).group?.startsWith("mt5-ea:"),
      ),
      "Use a new account; do not mix imports.",
    );
    // Snapshot-only heartbeat does not modify execution history.
    if (body.mode === "snapshot") {
      requireValue(body.deals.length === 0 && body.snapshot !== undefined, "Invalid heartbeat.");
      const snapshot = validateMt5Snapshot(body.snapshot);
      db.transaction(() => {
        recordMt5Levels(accountId, snapshot, new Date().toISOString());
        db.update(accounts)
          .set({ snapshotJson: JSON.stringify(snapshot), lastSyncAt: new Date().toISOString() })
          .where(eq(accounts.id, accountId))
          .run();
      });
      return ok({ heartbeat: true });
    }
    const incremental = body.mode === "incremental";
    const known = new Map(existing.map((e) => [JSON.parse(e.importMetadataJson!).id, e]));
    const seeds = new Map<string, { group: string; symbol: string; quantity: number }>();
    for (const e of existing) {
      const group = JSON.parse(e.importMetadataJson!).group;
      const seed = seeds.get(group) ?? { group, symbol: e.symbol, quantity: 0 };
      seed.quantity += e.quantity * (e.side === "buy" ? 1 : -1);
      seeds.set(group, seed);
    }
    // Incremental batches must contain only new tickets; retries fall back to full reconciliation.
    const pending = incremental
      ? body.deals.filter((d: any) => {
          const old = known.get(d?.ticket);
          if (!old) return true;
          const meta = JSON.parse(old.importMetadataJson!);
          requireValue(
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
      const meta = JSON.parse(old.importMetadataJson!);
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
      const result = insertExecutions(
        accountId,
        incremental ? rows : rows.filter((r) => !known.has(r.importMetadata!.id)),
        "sync",
        undefined,
        { preserveFees: true },
      );
      requireValue(result.skipped === 0, "Incomplete execution import.");
      if (snapshot) recordMt5Levels(accountId, snapshot, new Date().toISOString());
      db.update(accounts)
        .set({
          lastSyncAt: new Date().toISOString(),
          ...(snapshot ? { snapshotJson: JSON.stringify(snapshot) } : {}),
        })
        .where(eq(accounts.id, accountId))
        .run();
      return ok(result);
    });
  },
  { public: true },
);
