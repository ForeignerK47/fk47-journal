import { clock, type Commission, type Rules, type Monitor, type Deal } from "./risk";

export function tradingStats(trades: Deal[], zone: string, reset: string, today?: string) {
  const { day } = clock(zone, reset);
  const opened = new Set<string>(),
    profits = new Map<string, number>();
  let profit = 0,
    loss = 0,
    count = 0,
    wins = 0;
  for (const t of trades) {
    opened.add(day(Date.parse(t.openedAt)));
    if (t.closedAt) {
      const key = day(Date.parse(t.closedAt));
      if (key === today) {
        count++;
        if (t.netPnl > 0) {
          profit += t.netPnl;
          wins++;
        } else loss += t.netPnl;
      }
      profits.set(key, (profits.get(key) ?? 0) + t.netPnl);
    }
  }
  const daily = [...profits.values()];
  const total = daily.reduce((n, x) => n + x, 0);
  const best = daily.reduce((n, x) => Math.max(n, x), 0);
  return {
    total,
    best,
    profit,
    loss,
    count,
    winRate: count ? (100 * wins) / count : null,
    entries: opened.size,
    daily,
    consistency: total > 0 ? (100 * best) / total : null,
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

// Minimum extra net profit if the best day stays unchanged. Round up to the next cent.
export function consistencyGap(best: number, total: number, cap: number) {
  if (!(cap > 0 && best > 0)) return null;
  return Math.max(0, Math.ceil(((best * 100) / cap - total) * 100 - 1e-8) / 100);
}

export function floors(
  c: Rules,
  initial: number,
  m: Monitor | null | undefined,
  today: string,
  balance: number,
) {
  const current = m?.day === today ? m : null;
  const base = c.date === today && c.reference ? c.reference : (current?.base ?? null);
  const eod = Math.max(initial, m?.endHigh ?? 0, c.peak);
  const dailyAnchor =
    c.dailyTrail === "End of day"
      ? initial > 0
        ? eod
        : null
      : c.dailyTrail === "Equity" && current
        ? Math.max(base ?? -Infinity, current.highDay)
        : base;
  const anchor =
    c.trail === "Equity"
      ? Math.max(initial, m?.high ?? 0, c.peak)
      : c.trail === "End of day"
        ? eod
        : initial;
  const locked =
    c.trail === "Locked" &&
    initial > 0 &&
    Math.max(m?.highBalance ?? 0, m?.lastBalance ?? 0, balance) >= initial + c.lockTrigger;
  const cap = (c.trail === "Equity" || c.trail === "End of day") && c.lock ? c.lock : Infinity;
  return {
    daily: c.daily && dailyAnchor != null ? dailyAnchor - c.daily : null,
    overall:
      initial > 0 && c.total ? (locked ? c.lockFloor : Math.min(cap, anchor - c.total)) : null,
    locked,
  };
}

export function commissionTotals(rows: Commission[], zone: string, reset: string, today: string) {
  const { day } = clock(zone, reset);
  let daily: number | null = 0,
    cash = 0;
  const positions = new Map<string, number | null>();
  for (const { at, positionId, paid, cash: result } of rows) {
    const prior = positions.get(positionId);
    positions.set(positionId, prior === null || paid === null ? null : (prior ?? 0) + paid);
    if (day(Date.parse(at)) === today) {
      cash += result ?? 0;
      daily = daily === null || paid === null ? null : daily + paid;
    }
  }
  return { daily, positions, cash };
}

export function liveMilestones(
  cash: number,
  floating: number | undefined,
  goal: number,
  loss: number,
) {
  if (floating == null) return { net: null, toProfit: null, toLoss: null };
  const net = Math.round((cash + floating) * 1e8) / 1e8;
  return { net, toProfit: Math.max(0, goal - net), toLoss: Math.max(0, loss + net) };
}

// A fill ledger can recover a missed balance, but cannot price positions at a past reset.
export function recoveredReset(
  a: import("./risk").Feed,
  day: (ms: number) => string,
  today: string,
  needsEquity: boolean,
) {
  if (!a.full || !a.s || a.offline || !a.commissions?.length || !(a.initial > 0)) return null;
  if (
    needsEquity &&
    a.trades.some(
      (t) =>
        day(Date.parse(t.openedAt)) < today &&
        (!t.closedAt || day(Date.parse(t.closedAt)) >= today),
    )
  )
    return null;
  let total = 0,
    current = 0;
  for (const row of a.commissions) {
    if (row.cash == null || !Number.isFinite(row.cash)) return null;
    const key = day(Date.parse(row.at));
    if (key > today) return null;
    total += row.cash;
    if (key === today) current += row.cash;
  }
  if (Math.abs(a.initial + total - a.s.balance) > 0.005) return null;
  return a.s.balance - current;
}
