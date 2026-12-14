import type { Position } from "./risk";
export function distance(p: Position, price: number | undefined) {
  if (!price || !p.pipSize) return "";
  const d = ((p.side === "buy" ? 1 : -1) * (price - p.entry)) / p.pipSize;
  return (
    " (" +
    Number(d.toFixed(2)).toLocaleString("en-US", {
      signDisplay: "exceptZero",
      maximumFractionDigits: 2,
    }) +
    ")"
  );
}
export function basket(rows: Position[]) {
  return (
    rows.length > 1 && rows.every((p) => p.symbol === rows[0]?.symbol && p.side === rows[0].side)
  );
}
export function level(
  rows: Position[],
  paid: Map<string, number | null>,
  net: number,
  stop: boolean,
) {
  const first = rows[0],
    tick = first?.tickSize;
  if (!first || !tick || tick <= 0 || !(first.price! > 0) || !Number.isFinite(net))
    throw Error("Refresh prices with JournalLabSync 1.201.");
  let fees = 0,
    weight = 0,
    weighted = 0;
  for (const p of rows) {
    const fee = paid.get(p.id);
    if (
      fee == null ||
      p.symbol !== first.symbol ||
      p.side !== first.side ||
      p.tickSize !== tick ||
      !(p.perUnit! > 0 && p.profitUnit! > 0)
    )
      throw Error("Use one symbol and direction with complete commission and tick data.");
    fees += fee;
    weight += p.quantity;
    weighted += p.entry * p.quantity;
  }
  const side = first.side === "buy" ? 1 : -1;
  // Piecewise linear account-currency valuation, including asymmetric profit and loss ticks.
  let price = weighted / weight;
  for (let n = 0; n <= rows.length + 1; n++) {
    let value = -fees,
      slope = 0;
    for (const p of rows) {
      const change = side * (price - p.entry);
      const unit = (change >= 0 ? p.profitUnit! : p.perUnit!) * p.quantity;
      value += change * unit;
      slope += unit;
    }
    if (Math.abs(value - net) < 1e-7) break;
    price += (side * (net - value)) / slope;
  }
  const rounded = Number(
    (
      (side === 1 ? Math.ceil(price / tick - 1e-8) : Math.floor(price / tick + 1e-8)) * tick
    ).toFixed(10),
  );
  if (
    !(rounded > 0 && Number.isFinite(rounded)) ||
    side * (rounded - first.price!) * (stop ? -1 : 1) <= 0
  )
    throw Error("Level is on the wrong side of the market. Check the price and target.");
  if (net === 0 && first.sl && side * (first.sl - rounded) >= 0)
    throw Error("Your existing stop already protects this level.");
  return rounded;
}
