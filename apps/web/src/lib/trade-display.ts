import { netReturnOnEntry } from "@luxalgo/journal-core";
import { fmtNumber, fmtPercent } from "./utils";

export type TradeBasis = { mt5Gain?: number | null };
export const usesLots = (trade: TradeBasis) => trade.mt5Gain !== undefined;
export function tradeReturn(trade: TradeBasis & Parameters<typeof netReturnOnEntry>[0]) {
  return trade.mt5Gain === undefined ? netReturnOnEntry(trade) : trade.mt5Gain;
}
export function gainText(ratio: number | null) {
  if (ratio === null) return "–";
  if (ratio !== 0 && Math.abs(ratio) < 0.00005)
    return (ratio > 0 ? "+" : "") + Number((ratio * 100).toPrecision(2)) + "%";
  return (ratio > 0 ? "+" : "") + fmtPercent(ratio, 2);
}
export const lotSize = (quantity: number) => fmtNumber(quantity, 4);
