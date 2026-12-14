import type { ImportedExecution } from "@luxalgo/journal-importers";
import { mt5Utc } from "./mt5-time";
import { requireValue } from "./api";
export function mapMt5Deals(
  input: unknown[],
  offset: number,
  seed: { group: string; symbol: string; quantity: number }[] = [],
  zone?: string,
): ImportedExecution[] {
  const rows: ImportedExecution[] = [];
  const ids = new Set<string>();
  const symbols = new Map<string, string>();
  const balances = new Map(seed.map((s) => [s.group, s.quantity]));
  for (const s of seed) symbols.set(s.group, s.symbol);
  const deals = [...input] as Record<string, unknown>[];
  for (const d of deals) {
    requireValue(
      d &&
        typeof d.ticket === "string" &&
        /^\d{1,20}$/.test(d.ticket) &&
        typeof d.position === "string" &&
        /^\d{1,20}$/.test(d.position) &&
        d.position !== "0" &&
        typeof d.symbol === "string" &&
        d.symbol.length > 0 &&
        d.symbol.length <= 100 &&
        (d.side === "buy" || d.side === "sell") &&
        (d.entry === "in" || d.entry === "out" || d.entry === "inout" || d.entry === "outby") &&
        typeof d.time === "number" &&
        Number.isSafeInteger(d.time) &&
        typeof d.volume === "number" &&
        Number.isFinite(d.volume) &&
        d.volume > 0 &&
        typeof d.price === "number" &&
        Number.isFinite(d.price) &&
        typeof d.fee === "number" &&
        Number.isFinite(d.fee) &&
        (d.commissionPaid === undefined ||
          (typeof d.commissionPaid === "number" &&
            Number.isFinite(d.commissionPaid) &&
            d.commissionPaid >= 0)) &&
        typeof d.profit === "number" &&
        Number.isFinite(d.profit),
      "Invalid MT5 deal.",
    );
  }
  deals.sort(
    (a, b) =>
      Number(a.time) - Number(b.time) ||
      (BigInt(String(a.ticket)) < BigInt(String(b.ticket)) ? -1 : 1),
  );
  for (const d of deals) {
    const ticket = String(d.ticket);
    requireValue(!ids.has(ticket), "Duplicate ticket in payload.");
    ids.add(ticket);
    requireValue(Number.isSafeInteger(Number(ticket)), "Ticket exceeds safe ordering range.");
    const group = "mt5-ea:" + d.position;
    requireValue(
      !symbols.has(group) || symbols.get(group) === d.symbol,
      "Position symbol changed.",
    );
    symbols.set(group, String(d.symbol));
    const previous = balances.get(group) ?? 0;
    const signed = Number(d.volume) * (d.side === "buy" ? 1 : -1);
    const opposite = previous * signed < 0;
    requireValue(
      d.entry === "in"
        ? !opposite
        : opposite &&
            (d.entry === "inout"
              ? Math.abs(signed) > Math.abs(previous) + 1e-9
              : Math.abs(signed) <= Math.abs(previous) + 1e-9),
      "Incomplete or inconsistent MT5 position history.",
    );
    balances.set(group, Math.abs(previous + signed) < 1e-9 ? 0 : previous + signed);
    const timestamp = mt5Utc(Number(d.time), offset, zone);
    requireValue(timestamp > 0 && timestamp < 4102444800000, "Invalid timestamp.");
    rows.push({
      symbol: String(d.symbol),
      side: d.side as "buy" | "sell",
      quantity: Number(d.volume),
      price: Number(d.price),
      fee: Number(d.fee),
      executedAt: new Date(timestamp).toISOString(),
      importMetadata: {
        id: ticket,
        group,
        order: Number(ticket),
        preserveFee: true,
        ...(d.commissionPaid !== undefined ? { commissionPaid: d.commissionPaid } : {}),
        ...(d.entry !== "in" ? { reportedGrossPnl: Number(d.profit) } : {}),
      },
    });
  }
  return rows;
}
