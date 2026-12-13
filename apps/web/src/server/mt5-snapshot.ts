import { requireValue } from "./api";
const finite = (x: unknown): x is number => typeof x === "number" && Number.isFinite(x);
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
    };
  });
  return { balance: s.balance, equity: s.equity, positions };
}
