import { authenticateMt5 } from "@/server/mt5-connections";
import { eq } from "drizzle-orm";
import { mapMt5Deals } from "@/server/mt5-deals";
import { accounts, db } from "@/db";
import { bad, handler, ok, requireValue } from "@/server/api";
import { insertExecutions, listExecutions } from "@/server/executions";

export const runtime = "nodejs";

// Dedicated account binding; never accept a journal account ID from the EA.
export const POST = handler(async (request: Request) => {
  const binding = authenticateMt5(request.headers.get("authorization"));
  if (!binding) return bad("Unauthorized", 401);
  const { accountId, login, server, offset } = binding;
  const account = db.select().from(accounts).where(eq(accounts.id, accountId)).get();
  requireValue(account && !account.archivedAt && account.kind === "import", "Use a dedicated active import account.");
  const raw = await request.text();
  requireValue(raw.length <= 8_000_000, "History exceeds size limit.");
  let body;
  try { body = JSON.parse(raw); } catch { return bad("Invalid JSON"); }
  if (!authenticateMt5(request.headers.get("authorization"))) return bad("Unauthorized", 401);
  requireValue(body && body.login === login && body.server === server && body.currency === account.currency,
    "MT5 account identity or currency mismatch.");
  requireValue(Array.isArray(body.deals) && body.deals.length <= 20000, "Invalid or oversized deal history.");
  const existing = listExecutions(accountId);
  requireValue(existing.every(r => r.source === "sync" && r.importMetadataJson &&
    JSON.parse(r.importMetadataJson).group?.startsWith("mt5-ea:")), "Use a new account; do not mix imports.");
  const rows = mapMt5Deals(body.deals, offset);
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
