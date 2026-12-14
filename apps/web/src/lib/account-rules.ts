import { clock, type Deal } from "./risk";

export function tradingStats(trades: Deal[], zone: string, reset: string) {
  const { day } = clock(zone, reset);
  const opened = new Set<string>(),
    profits = new Map<string, number>();
  for (const t of trades) {
    opened.add(day(Date.parse(t.openedAt)));
    if (t.closedAt) {
      const key = day(Date.parse(t.closedAt));
      profits.set(key, (profits.get(key) ?? 0) + t.netPnl);
    }
  }
  const daily = [...profits.values()];
  const total = daily.reduce((n, x) => n + x, 0);
  return {
    entries: opened.size,
    daily,
    consistency: total > 0 ? (100 * daily.reduce((n, x) => Math.max(n, x), 0)) / total : null,
  };
}
export function qualifyingDays(
  stats: ReturnType<typeof tradingStats>,
  threshold: number,
  initial: number,
) {
  if (!threshold) return stats.entries;
  if (!(initial > 0)) return null;
  return stats.daily.filter((n) => n > 0 && n + 1e-8 >= (initial * threshold) / 100).length;
}
export function convertRule(value: number, initial: number, toPercent: boolean) {
  return Number((toPercent ? (value * 100) / initial : (value * initial) / 100).toFixed(8));
}
