import { expect, it } from "vitest";
import { convertRule, qualifyingDays, tradingStats } from "../src/lib/account-rules";
const trade = (n: number, start: string, end: string | null) => ({
  key: start,
  quantity: 1,
  symbol: "USD",
  openedAt: start,
  closedAt: end,
  netPnl: n,
});
const stats = tradingStats(
  [
    trade(70, "2026-05-04T04:00Z", "2026-05-04T06:00Z"),
    trade(-20, "2026-05-04T05:00Z", "2026-05-05T02:00Z"),
    trade(30, "2026-05-05T05:00Z", "2026-05-05T06:00Z"),
    trade(0, "2026-05-06T05:00Z", null),
  ],
  "UTC",
  "04:00",
);
it("counts distinct entry days including open trades and groups net closes at reset", () => {
  expect(qualifyingDays(stats, 0, 10000)).toBe(3);
  expect(stats.daily).toEqual([50, 30]);
  expect(qualifyingDays(stats, 0.5, 10000)).toBe(1);
  expect(qualifyingDays(stats, 0.51, 10000)).toBe(0);
  expect(qualifyingDays(stats, 0.5, 0)).toBeNull();
  expect(stats.consistency).toBe(62.5);
  expect(tradingStats([], "UTC", "00:00").consistency).toBeNull();
});
it("converts between starting balance percentages and cash", () => {
  expect(convertRule(1250, 25000, true)).toBe(5);
  expect(convertRule(0.5, 25000, false)).toBe(125);
});
