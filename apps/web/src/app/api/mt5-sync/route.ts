import { timingSafeEqual } from "node:crypto";
import { eq } from "drizzle-orm";
import type { ImportedExecution } from "@luxalgo/journal-importers";
import { accounts, db } from "@/db";
import { bad, handler, ok, requireValue } from "@/server/api";
import { insertExecutions, listExecutions } from "@/server/executions";

export const runtime = "nodejs";

// Dedicated account binding; never accept a journal account ID from the EA.
export const POST = handler(async (request: Request) => {
  const token = process.env.MT5_SYNC_TOKEN ?? "";
  const supplied = request.headers.get("authorization") ?? "";
  const expected = Buffer.from("Bearer " + token);
  const actual = Buffer.from(supplied);
  if (token.length < 32 || actual.length !== expected.length || !timingSafeEqual(actual, expected))
    return bad("Unauthorized", 401);
  const accountId = process.env.MT5_SYNC_ACCOUNT_ID;
  const login = process.env.MT5_SYNC_LOGIN;
  const server = process.env.MT5_SYNC_SERVER;
  const offset = Number(process.env.MT5_SYNC_OFFSET_MINUTES);
  requireValue(accountId && login && server && Number.isInteger(offset) && Math.abs(offset) <= 840,
    "Configure MT5 account binding and broker time offset.");
  const account = db.select().from(accounts).where(eq(accounts.id, accountId)).get();
  requireValue(account && !account.archivedAt && account.kind === "import", "Use a dedicated active import account.");
  const raw = await request.text();
  requireValue(raw.length <= 8_000_000, "History exceeds size limit.");
  const body = JSON.parse(raw);
  requireValue(body && body.login === login && body.server === server && body.currency === account.currency,
    "MT5 account identity or currency mismatch.");
  requireValue(Array.isArray(body.deals) && body.deals.length <= 20000, "Invalid or oversized deal history.");
  const rows: ImportedExecution[] = [];
  const ids = new Set<string>();
  const balances = new Map<string, number>();
  const existing = listExecutions(accountId);
  requireValue(existing.every(r => r.source === "sync" && r.importMetadataJson &&
    JSON.parse(r.importMetadataJson).group?.startsWith("mt5-ea:")), "Use a new account; do not mix imports.");
  const deals = body.deals as Record<string, unknown>[];
  for (const d of deals) {
    requireValue(d && typeof d.ticket === "string" && /^\d{1,20}$/.test(d.ticket) &&
      typeof d.position === "string" && /^\d{1,20}$/.test(d.position) && d.position !== "0" &&
      typeof d.symbol === "string" && d.symbol.length > 0 && d.symbol.length <= 100 &&
      (d.side === "buy" || d.side === "sell") &&
      (d.entry === "in" || d.entry === "out" || d.entry === "inout" || d.entry === "outby") &&
      typeof d.time === "number" && Number.isSafeInteger(d.time) &&
      typeof d.volume === "number" && Number.isFinite(d.volume) && d.volume > 0 &&
      typeof d.price === "number" && Number.isFinite(d.price) &&
      typeof d.fee === "number" && Number.isFinite(d.fee) &&
      typeof d.profit === "number" && Number.isFinite(d.profit), "Invalid MT5 deal.");
  }
  deals.sort((a,b) => Number(a.time)-Number(b.time) ||
    (BigInt(String(a.ticket)) < BigInt(String(b.ticket)) ? -1 : 1));
  for (const d of deals) {
    const ticket = String(d.ticket);
    requireValue(!ids.has(ticket), "Duplicate ticket in payload.");
    ids.add(ticket);
    const group = "mt5-ea:" + d.position;
    const previous = balances.get(group) ?? 0;
    const signed = Number(d.volume) * (d.side === "buy" ? 1 : -1);
    const opposite = previous * signed < 0;
    requireValue(d.entry === "in" ? !opposite :
      opposite && (d.entry === "inout" ? Math.abs(signed) > Math.abs(previous)+1e-9 :
      Math.abs(signed) <= Math.abs(previous)+1e-9), "Incomplete or inconsistent MT5 position history.");
    balances.set(group, Math.abs(previous+signed)<1e-9 ? 0 : previous+signed);
    const timestamp = Number(d.time) - offset * 60000;
    requireValue(timestamp > 0 && timestamp < 4102444800000, "Invalid timestamp.");
    rows.push({
      symbol: String(d.symbol), side: d.side as "buy" | "sell", quantity: Number(d.volume),
      price: Number(d.price), fee: Number(d.fee), executedAt: new Date(timestamp).toISOString(),
      importMetadata: { id: ticket, group, order: rows.length, preserveFee: true,
        ...(d.entry !== "in" ? { reportedGrossPnl: Number(d.profit) } : {}) },
    });
  }
  // Reject corrections or missing previously synced tickets rather than duplicating them.
  const byId = new Map(rows.map(r => [r.importMetadata!.id, r]));
  for (const old of existing) {
    const meta = JSON.parse(old.importMetadataJson!);
    const row = byId.get(meta.id);
    requireValue(row && row.symbol === old.symbol && row.side === old.side &&
      row.quantity === old.quantity && row.price === old.price && row.fee === old.fee &&
      row.executedAt === old.executedAt && row.importMetadata!.group === meta.group &&
      row.importMetadata!.order === meta.order &&
      row.importMetadata!.reportedGrossPnl === meta.reportedGrossPnl,
      "Previously synced history changed or is missing; reconcile before continuing.");
  }
  const result = insertExecutions(accountId, rows, "sync", undefined, { preserveFees: true });
  db.update(accounts).set({ lastSyncAt: new Date().toISOString() }).where(eq(accounts.id, accountId)).run();
  return ok(result);
}, { public: true });
