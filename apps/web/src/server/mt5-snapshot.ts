import { requireValue } from "./api";
const finite = (x: unknown): x is number => typeof x === "number" && Number.isFinite(x);
function extra<K extends string>(o: unknown, keys: K[]) {
  const result: Partial<Record<K, number>> = {};
  for (const k of keys) {
    const v = (o as Record<string, unknown>)[k];
    if (v == null) continue;
    requireValue(finite(v), "Invalid risk reading.");
    result[k] = v;
  }
  return result;
}
export function validateMt5Snapshot(value: unknown) {
  const s = value as { balance: unknown; equity: unknown; positions: unknown[] };
  requireValue(
    s &&
      finite(s.balance) &&
      finite(s.equity) &&
      Array.isArray(s.positions) &&
      s.positions.length <= 5000,
    "Invalid MT5 snapshot.",
  );
  const ids = new Set<string>();
  const positions = s.positions.map((value) => {
    const p = value as {
      id: string;
      symbol: string;
      side: string;
      quantity: number;
      entry: number;
      sl: number;
      tp: number;
      profit: number;
    };
    requireValue(
      p &&
        typeof p.id === "string" &&
        /^\d{1,20}$/.test(p.id) &&
        !ids.has(p.id) &&
        typeof p.symbol === "string" &&
        p.symbol.length > 0 &&
        p.symbol.length <= 100 &&
        (p.side === "buy" || p.side === "sell") &&
        finite(p.quantity) &&
        p.quantity > 0 &&
        finite(p.entry) &&
        finite(p.sl) &&
        finite(p.tp) &&
        finite(p.profit),
      "Invalid MT5 position.",
    );
    const meta = value as Record<string, unknown>;
    const currency = (v: unknown) =>
      typeof v === "string" && /^[A-Z]{3}$/.test(v) ? v : undefined;
    ids.add(p.id);
    return {
      id: p.id,
      symbol: p.symbol,
      side: p.side,
      quantity: p.quantity,
      entry: p.entry,
      sl: p.sl,
      tp: p.tp,
      profit: p.profit,
      ...(currency(meta.baseCurrency) ? { baseCurrency: currency(meta.baseCurrency) } : {}),
      ...(currency(meta.profitCurrency) ? { profitCurrency: currency(meta.profitCurrency) } : {}),
      ...extra(p, [
        "forex",
        "tickSize",
        "pipSize",
        "profitUnit",
        "price",
        "point",
        "step",
        "minLot",
        "maxLot",
        "perUnit",
        "slCash",
        "tpCash",
        "age",
        "lotMargin",
        "quoteAge",
      ]),
    };
  });
  return {
    balance: s.balance,
    equity: s.equity,
    positions,
    ...extra(s, [
      "margin",
      "free",
      "leverage",
      "call",
      "stopOut",
      "mode",
      "floating",
      "serverTime",
      "triggerTarget",
      "triggerStart",
      "armedTarget",
      "dual",
      "armedLoss",
      "execution",
      "ack",
      "failed",
    ]),
  };
}
