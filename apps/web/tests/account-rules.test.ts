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
import { commissionTotals, consistencyGap, floors } from "../src/lib/account-rules";
import { defaults } from "../src/lib/risk";
it("uses closed trades for today's totals across reset, including break-even trades", () => {
  const d = tradingStats(
    [70, -20, 0]
      .map((n) => trade(n, "2026-05-03T10:00Z", "2026-05-05T02:00Z"))
      .concat(
        trade(90, "2026-05-05T05:00Z", "2026-05-05T06:00Z"),
        trade(0, "2026-05-04T05:00Z", null),
      ),
    "UTC",
    "04:00",
    "2026-05-04",
  );
  expect(d).toMatchObject({ count: 3, profit: 70, loss: -20, best: 90, total: 140 });
  expect(d.winRate).toBeCloseTo(100 / 3);
  expect(consistencyGap(90, 140, 30)).toBe(160);
  expect(consistencyGap(100, -20, 30)).toBe(353.34);
  expect(consistencyGap(100, 400, 25)).toBe(0);
  expect(consistencyGap(0, 0, 30)).toBeNull();
});
it("separates daily peaks, overall peaks and closing highs, locking only on balance", () => {
  const m = {
    day: "2026-05-04",
    base: 10100,
    highDay: 10400,
    lowDay: 10000,
    high: 10900,
    endHigh: 10300,
    lastBalance: 10200,
    gap: false,
    breaches: [],
  };
  const c = { ...defaults, daily: 200, total: 500 };
  const calc = (dailyTrail: string, trail: string) =>
    floors({ ...c, dailyTrail, trail }, 10000, m, m.day, 10200);
  expect(calc("Static", "Static")).toMatchObject({ daily: 9900, overall: 9500 });
  expect(calc("Equity", "Equity")).toMatchObject({ daily: 10200, overall: 10400 });
  expect(calc("End of day", "End of day")).toMatchObject({ daily: 10100, overall: 9800 });
  expect(floors(c, 10000, m, "2026-05-05", 10200).daily).toBeNull();
  const locked = { ...c, trail: "Locked", lockTrigger: 500, lockFloor: 10050 };
  expect(floors(locked, 10000, m, m.day, 10200).overall).toBe(9500);
  expect(floors(locked, 10000, m, m.day, 10500).overall).toBe(10050);
  expect(floors(locked, 10000, { ...m, highBalance: 10500 }, m.day, 10100).overall).toBe(10050);
});

it("counts only today's commission charges and keeps all fills for each open position", () => {
  const rows = [
    { positionId: "1", at: "2026-12-14T03:59Z", paid: 1 },
    { positionId: "1", at: "2026-12-14T04:00Z", paid: 2 },
    { positionId: "2", at: "2026-12-14T05:00Z", paid: 0.5 },
  ];
  const totals = commissionTotals(rows, "UTC", "04:00", "2026-12-14");
  expect(totals.daily).toBe(2.5);
  expect(totals.positions.get("1")).toBe(3);
  const missing = commissionTotals(
    [...rows, { ...rows[1]!, paid: null }],
    "UTC",
    "04:00",
    "2026-12-14",
  );
  expect(missing.daily).toBeNull();
  expect(missing.positions.get("1")).toBeNull();
  expect(missing.positions.get("2")).toBe(0.5);
});
