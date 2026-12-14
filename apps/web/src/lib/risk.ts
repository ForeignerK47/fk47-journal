import type { validateMt5Snapshot } from "../server/mt5-snapshot";
export type Snapshot = ReturnType<typeof validateMt5Snapshot>;
export type Position = Snapshot["positions"][number];
export type Reading = {
  quotes: string;
  at: number;
  first_at: number;
  balance: number;
  equity: number;
  high: number;
  low: number;
  start_balance: number;
  start_equity: number;
  margin: number | null;
  risk: number | null;
  gap: number;
};
export type Deal = {
  positionId?: string;
  key: string;
  symbol: string;
  openedAt: string;
  closedAt: string | null;
  quantity: number;
  netPnl: number;
};
export type Observation = {
  at: number;
  id: string;
  symbol: string;
  action: string;
  volume: number;
  sl: number;
  tp: number;
  risk: number | null;
  price?: number;
};
export type First = { at: number; risk: number | null; reward: number | null };
export const fields = {
  daily: "Daily loss",
  total: "Maximum loss",
  personal: "Personal daily loss",
  weekly: "Weekly loss",
  monthly: "Monthly loss",
  target: "Daily profit target",
  peak: "Confirmed prior high",
  lock: "Trailing floor cap",
  reference: "Confirmed reset value",
  warn: "Warning at %",
  stale: "Stale after seconds",
  giveback: "Max giveback %",
  per: "Risk per trade %",
  combined: "Combined downside %",
  lots: "Maximum lots",
  rr: "Minimum reward / risk",
  count: "Trades per day",
  weekCount: "Trades per week",
  losses: "Consecutive losses",
  positions: "Concurrent positions",
  same: "Positions per symbol",
  cooldown: "Cooldown minutes",
  concentration: "Group concentration %",
  duration: "Max holding minutes",
  days: "Minimum trading days",
  best: "Best day cap %",
  profit: "Payout profit threshold",
  inactive: "Inactivity days",
  allocation: "Maximum gross exposure",
  cap: "Daily profit cap",
  fx: "Reporting units per account unit",
};
export type Limit = keyof typeof fields;
export const defaults = {
  ...(Object.fromEntries(Object.keys(fields).map((k) => [k, 0])) as Record<Limit, number>),
  dayGainPercent: 0,
  percentView: false,
  warn: 75,
  stale: 30,
  zone: "UTC",
  reset: "00:00",
  basis: "Balance",
  trail: "Static",
  dailyTrail: "Static",
  lockTrigger: 0,
  lockFloor: 0,
  milestoneLoss: 0,
  date: "",
  from: "00:00",
  until: "00:00",
  expires: "",
  blackout: "",
  groups: "",
  reporting: "USD",
  notify: false,
  noWeekend: false,
  noNight: false,
  mandatory: true,
  noWiden: false,
  verified: false,
};
export type Rules = typeof defaults;
export type Monitor = {
  day: string;
  high: number;
  endHigh: number;
  reached?: number;
  cashToday?: number;
  highBalance?: number;
  lastBalance: number;
  highDay: number;
  lowDay: number;
  base: number | null;
  gap: boolean;
  breaches: { day: string; at: number; equity: number; floor: number; kind: string }[];
};
export type Commission = { at: string; positionId: string; paid: number | null; cash?: number };
export type Feed = {
  firm?: import("./ftm").ObjectiveInput;
  offline?: boolean;
  controls?: { auto: boolean; status?: string };
  commissions?: Commission[];
  monitor?: Monitor | null;
  revision: number;
  id: string;
  name: string;
  currency: string;
  initial: number;
  config: Rules;
  s: Snapshot | null;
  full: number | null;
  events: Observation[];
  first: Record<string, First>;
  trades: Deal[];
  samples: Reading[];
  offset: number;
  brokerZone?: string;
};
export const sum = (xs: (number | null | undefined)[]) =>
  xs.every((x) => x != null && Number.isFinite(x))
    ? (xs as number[]).reduce((a, b) => a + b, 0)
    : null;
export const ratio = (n: number | null | undefined, d: number | null | undefined) =>
  n != null && d != null && d > 0 ? n / d : null;
export function position(p: Position) {
  const sign = p.side === "buy" ? 1 : -1;
  const valid =
    p.price != null && p.price > 0 && p.quoteAge != null && p.quoteAge >= 0 && p.quoteAge <= 60;
  const sl = valid && p.sl > 0 && sign * (p.price! - p.sl) > 0 ? (p.slCash ?? null) : null;
  const tp = valid && p.tp > 0 && sign * (p.tp - p.price!) > 0 ? (p.tpCash ?? null) : null;
  const down = sl == null ? null : Math.max(0, p.profit - sl);
  const risk = sl == null ? null : Math.max(0, -sl);
  const exposure = valid && p.perUnit && p.perUnit > 0 ? p.price! * p.perUnit * p.quantity : null;
  return {
    ...p,
    sign,
    slValue: sl,
    tpValue: tp,
    down,
    risk,
    exposure,
    locked: sl == null ? null : Math.max(0, sl),
    remainingRR: ratio(tp == null ? null : tp - p.profit, down),
  };
}
export function size(
  budget: number,
  entry: number,
  stop: number,
  unit: number,
  step: number,
  min: number,
  max: number,
  cost: number,
) {
  if (
    ![budget, entry, stop, unit, step, min, max].every((v) => Number.isFinite(v) && v > 0) ||
    entry === stop ||
    cost < 0 ||
    min > max
  )
    return null;
  const loss = Math.abs(entry - stop) * unit + cost;
  const lots = Number((Math.floor(Math.min(max, budget / loss) / step + 1e-10) * step).toFixed(8));
  return lots >= min && lots <= max && lots * loss <= budget + 1e-8
    ? { lots, risk: lots * loss }
    : null;
}
const zones = new Map<string, Map<number, string>>();
export function clock(zone: string, reset: string) {
  const zoneKey = zone + reset;
  if (!zones.has(zoneKey)) {
    if (zones.size >= 8) zones.delete(zones.keys().next().value!);
    zones.set(zoneKey, new Map());
  }
  const fmt = new Intl.DateTimeFormat("sv-SE", {
    timeZone: zone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });
  const stamp = (t: number) => fmt.format(t);
  const memo = zones.get(zoneKey)!;
  const day = (t: number) => {
    const cacheKey = Math.floor(t / 60000);
    if (memo.has(cacheKey)) return memo.get(cacheKey)!;
    const str = stamp(t),
      d = str.slice(0, 10);
    const result =
      str.slice(-5) < reset ? new Date(Date.parse(d) - 86400000).toISOString().slice(0, 10) : d;
    if (memo.size > 120000) memo.clear();
    memo.set(cacheKey, result);
    return result;
  };
  function next(t: number) {
    const key = day(t);
    let a = t,
      b = t + 27 * 3600000;
    while (b - a > 1000) {
      const mid = Math.floor((a + b) / 2);
      if (day(mid) === key) a = mid;
      else b = mid;
    }
    return b;
  }
  return { stamp, day, next };
}
export function analyze(a: Feed, now: number) {
  const c = a.config,
    { day, stamp, next } = clock(c.zone, c.reset),
    today = day(now),
    time = stamp(now).slice(-5);
  const week = new Date(Date.parse(today) - ((new Date(today).getUTCDay() + 6) % 7) * 86400000)
    .toISOString()
    .slice(0, 10);
  const days = new Map<string, Reading & { peakRisk: number | null; peakMargin: number | null }>();
  for (const r of a.samples) {
    const d = day(r.at),
      prev = days.get(d);
    days.set(d, {
      ...r,
      first_at: prev?.first_at ?? r.first_at,
      start_balance: prev?.start_balance ?? r.start_balance,
      start_equity: prev?.start_equity ?? r.start_equity,
      high: Math.max(prev?.high ?? -Infinity, r.high),
      low: Math.min(prev?.low ?? Infinity, r.low),
      gap: Math.max(prev?.gap ?? 0, r.gap),
      peakRisk: r.risk == null ? (prev?.peakRisk ?? null) : Math.max(prev?.peakRisk ?? 0, r.risk),
      peakMargin:
        r.margin == null ? (prev?.peakMargin ?? null) : Math.max(prev?.peakMargin ?? 0, r.margin),
    });
  }
  let trailing = Math.max(a.initial, c.peak);
  const daily = [c.daily, c.personal].filter(Boolean),
    limit = daily.length ? Math.min(...daily) : 0;
  const history = [...days].map(([date, d]) => {
    const ref =
      c.date === date && c.reference
        ? c.reference
        : stamp(d.first_at).slice(-5) !== c.reset
          ? null
          : c.basis === "Balance"
            ? d.start_balance
            : c.basis === "Equity"
              ? d.start_equity
              : Math.max(d.start_balance, d.start_equity);
    const boundary = limit && ref != null ? ref - limit : null;
    const result = {
      ...d,
      date,
      drawdown: 0,
      recovery: null as number | null,
      near: 0,
      dailyHit: boundary == null ? null : d.low <= boundary,
      overallHit: !a.initial || !c.total ? null : (false as boolean | null),
    };
    return result;
  });
  let prevDay = "",
    localPeak = 0,
    peakTime = 0,
    balance = 0,
    recoveryTarget = 0,
    recoveryStart = 0;
  const lookup = new Map(history.map((h) => [h.date, h]));
  for (const row of a.samples) {
    const key = day(row.at),
      h = lookup.get(key)!;
    if (prevDay !== key) {
      if (prevDay && c.trail === "End of day") trailing = Math.max(trailing, balance);
      prevDay = key;
      localPeak = row.start_equity;
      peakTime = row.first_at;
      recoveryTarget = 0;
    }
    balance = row.balance;
    // Minute highs and lows are unordered. Compare a low only with an earlier peak.
    if (localPeak - row.low > h.drawdown) {
      h.drawdown = localPeak - row.low;
      recoveryTarget = localPeak;
      recoveryStart = peakTime;
      h.recovery = null;
    }
    if (recoveryTarget && row.equity >= recoveryTarget) {
      h.recovery = row.at - recoveryStart;
      recoveryTarget = 0;
    }
    if (row.high > localPeak) {
      localPeak = row.high;
      peakTime = row.at;
    }
    if (h.overallHit != null) {
      const floor =
        c.trail === "Static"
          ? a.initial - c.total
          : Math.min(c.lock || Infinity, trailing - c.total);
      if (row.low <= floor) h.overallHit = true;
      if (row.low <= floor + c.total * (1 - c.warn / 100)) h.near++;
      if (c.trail === "Equity") {
        trailing = Math.max(trailing, row.high);
        if (row.equity <= Math.min(c.lock || Infinity, trailing - c.total)) h.overallHit = true;
      }
    }
  }
  const d = days.get(today),
    last = a.samples.at(-1),
    s = a.s;
  const age = last ? (now - last.at) / 1000 : Infinity,
    fresh = age >= 0 && age <= c.stale && !!s;
  const ps = (s?.positions ?? []).map(position);
  const down = sum(ps.map((p) => p.down)),
    gross = sum(ps.map((p) => p.exposure)),
    net = sum(ps.map((p) => (p.exposure == null ? null : p.exposure * p.sign)));
  const e = s?.equity ?? 0;
  const base =
    c.date === today && c.reference > 0
      ? c.reference
      : d && stamp(d.first_at).slice(-5) === c.reset
        ? c.basis === "Balance"
          ? d.start_balance
          : c.basis === "Equity"
            ? d.start_equity
            : Math.max(d.start_balance, d.start_equity)
        : null;
  const peak = Math.max(a.initial, a.monitor?.high ?? 0, c.peak, ...history.map((h) => h.high));
  const anchor =
    c.trail === "Static"
      ? a.initial
      : c.trail === "Equity"
        ? peak
        : Math.max(
            a.initial,
            c.peak,
            a.monitor?.endHigh ?? 0,
            ...history.filter((h) => h.date !== today).map((h) => h.balance),
          );
  const floor =
    c.total && a.initial > 0
      ? c.trail !== "Static" && c.lock
        ? Math.min(c.lock, anchor - c.total)
        : anchor - c.total
      : null;

  const dailyFloor = base != null && limit ? base - limit : null;
  const buffer = dailyFloor == null ? null : e - dailyFloor,
    overall = floor == null ? null : e - floor;
  const pnl = base == null ? null : e - base;
  const give = d ? Math.max(0, d.high - e) : null,
    back = ratio(give, d && base != null ? d.high - base : null);
  const opened = a.trades.filter((t) => day(Date.parse(t.openedAt)) === today);
  const closed = a.trades
    .filter((t) => t.closedAt)
    .sort((x, y) => x.closedAt!.localeCompare(y.closedAt!));
  const byDay = new Map<string, number>();
  for (const t of closed) {
    const k = day(Date.parse(t.closedAt!));
    byDay.set(k, (byDay.get(k) ?? 0) + t.netPnl);
  }
  const period = (start: string) => [...byDay].reduce((v, [k, n]) => (k >= start ? v + n : v), 0);
  const weekPL = period(week),
    monthPL = period(today.slice(0, 7)),
    total = period(""),
    best = ratio(Math.max(0, ...byDay.values()), total);
  let streak = 0;
  for (const t of closed) streak = t.netPnl < 0 ? streak + 1 : 0;
  const gaps = history.filter((h) => h.gap > c.stale * 1000);
  const missing: string[] = [],
    violations: string[] = [],
    warnings: string[] = [],
    passed: string[] = [];
  function check(name: string, v: boolean | null) {
    (v === null ? missing : v ? violations : passed).push(name);
  }
  function test(name: string, max: number, val: number | null) {
    if (!max) return;
    check(name, val == null ? null : val >= max);
    if (val != null && val < max && val >= (max * c.warn) / 100) warnings.push(name);
  }
  if (!s || s.balance <= 0 || s.equity <= 0) missing.push("Positive balance and equity");
  if (!fresh) missing.push("Fresh heartbeat");
  if (!a.full || now - a.full > 75 * 60000) missing.push("Recent full reconciliation");
  if (!c.verified) missing.push("Confirm account rules");
  if (!c.daily || !c.total || a.initial <= 0) missing.push("Account limits or starting balance");
  if (!d || base == null) missing.push("Reset reference");
  if (d && d.gap > c.stale * 1000) missing.push("Monitoring gap");
  if (c.trail !== "Static" && (!c.peak || gaps.length || a.monitor?.gap))
    missing.push("Trailing history incomplete");
  if (a.monitor?.breaches.some((b) => b.kind === "Overall" || b.day === today))
    violations.push("Recorded floor breach");
  if (!s || s.margin == null || s.serverTime == null) missing.push("EA account metrics");
  if (down == null || gross == null) missing.push("Quote, stop or symbol data");
  if (s?.serverTime != null) {
    const wall = a.brokerZone
      ? Date.parse(clock(a.brokerZone, "00:00").stamp(now).replace(" ", "T") + ":00Z")
      : now + a.offset * 60000;
    if (Math.abs(wall - s.serverTime * 1000) > 120000) missing.push("Broker clock mismatch");
  }
  test("Daily loss", limit, base == null ? null : base - e);
  test("Maximum loss", c.total, overall == null ? null : c.total - overall);
  if (d && dailyFloor != null && d.low <= dailyFloor) violations.push("Daily floor touched");
  if (d && floor != null && c.trail === "Static" && d.low <= floor)
    violations.push("Overall floor touched");
  test("Weekly realized loss", c.weekly, -weekPL);
  test("Monthly realized loss", c.monthly, -monthPL);
  test("Daily trades", c.count, opened.length);
  test(
    "Weekly trades",
    c.weekCount,
    a.trades.filter((t) => day(Date.parse(t.openedAt)) >= week).length,
  );
  test("Losing streak", c.losses, streak);
  test("Open positions", c.positions, ps.length);
  test("Profit giveback", c.giveback, back == null ? 0 : 100 * back);
  test("Gross allocation", c.allocation, gross);
  test("Daily profit cap", c.cap, pnl);
  test("Best day share", c.best, best == null ? null : 100 * best);
  const percent = (v: number | null) =>
    v == null || !s || s.balance <= 0 ? null : (v * 100) / s.balance;
  test("Combined downside", c.combined, percent(down));
  const groups = new Map<string, number>();
  for (const p of ps) {
    const tag = p.symbol + " #" + p.id;
    if (c.mandatory) check(tag + (p.sl ? " stop present" : " stop missing"), !p.sl);
    if (!p.tp) warnings.push(tag + " no target");
    test(tag + " risk", c.per, percent(p.risk));
    test(tag + " lots", c.lots, p.quantity);
    test(tag + " age", c.duration, p.age == null ? null : p.age / 60);
    test(tag + " symbol count", c.same, ps.filter((q) => q.symbol === p.symbol).length);
    if (c.rr)
      check(tag + " reward / risk", p.risk && p.tpValue != null ? p.tpValue / p.risk < c.rr : null);
    if (c.noNight)
      check(tag + " overnight", p.age == null ? null : day(now - p.age * 1000) !== today);
    const group =
      c.groups
        .split("\n")
        .find((l) =>
          l
            .split("=")[1]
            ?.split(",")
            .map((v) => v.trim())
            .includes(p.symbol),
        )
        ?.split("=")[0] || p.symbol;
    groups.set(group, (groups.get(group) ?? 0) + (p.exposure ?? 0));
  }
  if (gross)
    for (const [group, v] of groups)
      test(group + " concentration", c.concentration, (100 * v) / gross);
  const dates = a.trades.map((t) => Date.parse(t.openedAt));
  const inactive = dates.length ? (now - Math.max(...dates)) / 86400000 : null;
  test("Inactivity", c.inactive, inactive);
  if (c.expires) check("Account expired", today >= c.expires);
  if (c.noWeekend)
    check(
      "Weekend position",
      ps.length > 0 && [0, 6].includes(new Date(stamp(now).slice(0, 10)).getUTCDay()),
    );
  if (c.noWiden)
    check(
      "Observed stop widening",
      a.events.some((x) => day(x.at) === today && ["Widened", "Removed stop"].includes(x.action)),
    );
  const inSession = (t: string) =>
    c.from === c.until ||
    (c.from < c.until ? t >= c.from && t < c.until : t >= c.from || t < c.until);
  if (!inSession(time)) warnings.push("Outside session");
  const blocked = (t: string) =>
    c.blackout.split("\n").some((l) => {
      const [start, end] = l.split("/");
      return !!start && !!end && t >= start && t <= end;
    });
  if (blocked(stamp(now))) warnings.push("Restricted event window");
  for (const [i, t] of opened.entries()) {
    const at = Date.parse(t.openedAt),
      local = stamp(at),
      label = t.symbol + " " + local.slice(-5);
    if (!inSession(local) || blocked(local)) violations.push(label + " restricted entry");
    let lo = 0,
      hi = closed.length;
    while (lo < hi) {
      const mid = Math.floor((lo + hi) / 2);
      if (Date.parse(closed[mid]!.closedAt!) <= at) lo = mid + 1;
      else hi = mid;
    }
    const prev = closed[lo - 1];
    if (prev && prev.netPnl < 0) {
      if (at - Date.parse(prev.closedAt!) < c.cooldown * 60000)
        violations.push(label + " cooldown");
      if (prev.symbol === t.symbol && t.quantity > prev.quantity)
        warnings.push(label + " larger size after loss");
    }
    if (i >= 2 && at - Date.parse(opened[i - 2]!.openedAt) < 60000)
      warnings.push(label + " rapid entries");
  }
  const breakdown = new Map<string, number[]>();
  const entries = a.events.filter((x) => x.action === "First seen" || x.action === "Reversed");
  for (const x of entries) {
    if (x.risk == null) continue;
    const t = stamp(x.at);
    for (const key of [
      x.symbol,
      ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][new Date(t.slice(0, 10)).getUTCDay()]!,
      t.slice(-5, -3) + ":00",
    ]) {
      if (!breakdown.has(key)) breakdown.set(key, []);
      breakdown.get(key)!.push(x.risk);
    }
  }
  for (const x of entries.filter((x) => day(x.at) === today)) {
    const recent = entries.filter((y) => y.at < x.at && y.risk != null).slice(-3);
    if (
      recent.length === 3 &&
      x.risk != null &&
      x.risk > (1.5 * recent.reduce((n, y) => n + y.risk!, 0)) / 3
    )
      warnings.push(x.symbol + " risk above 150% of prior three");
  }
  const losses = new Map<string, number>();
  for (const t of closed)
    if (t.netPnl < 0 && day(Date.parse(t.closedAt!)) === today)
      losses.set(t.symbol, (losses.get(t.symbol) ?? 0) + 1);
  for (const [symbol, count] of losses) if (count >= 2) warnings.push(symbol + " repeated losses");
  if (c.target && pnl != null && pnl >= c.target) warnings.push("Daily target reached");
  if (s && s.margin && s.call != null && s.mode === 0 && (s.equity * 100) / s.margin <= s.call)
    violations.push("Margin call threshold");
  if (s && s.free != null && s.call != null && s.mode === 1 && s.free <= s.call)
    violations.push("Free margin threshold");
  if (down != null && ps.length && [buffer, overall].some((v) => v != null && v <= down))
    warnings.push("Projected stop losses reach a floor");
  if (c.trail !== "Static" && history.some((h) => h.overallHit))
    violations.push("Trailing floor previously touched");
  const lastLoss = closed
    .slice()
    .reverse()
    .find((t) => t.netPnl < 0);
  const cooldown = lastLoss
    ? Math.max(0, Date.parse(lastLoss.closedAt!) + c.cooldown * 60000 - now)
    : 0;
  if (cooldown) warnings.push("Cooldown active");
  const legs = new Map<string, number>();
  for (const p of ps)
    if (p.forex && p.baseCurrency && p.profitCurrency && p.exposure != null) {
      legs.set(p.baseCurrency, (legs.get(p.baseCurrency) ?? 0) + p.sign * p.exposure);
      legs.set(p.profitCurrency, (legs.get(p.profitCurrency) ?? 0) - p.sign * p.exposure);
    }
  const critical = violations.length > 0;
  const status = !fresh
    ? "Unknown"
    : critical
      ? "Limit reached"
      : missing.length
        ? "Unknown"
        : warnings.length
          ? "Warning"
          : "Within observed limits";
  return {
    ps,
    down,
    gross,
    net,
    base,
    peak,
    floor,
    dailyFloor,
    buffer,
    overall,
    pnl,
    give,
    back,
    legs: [...legs],
    cooldown,
    breakdown: [...breakdown],
    opened: opened.length,
    streak,
    weekPL,
    monthPL,
    total,
    best,
    days: byDay.size,
    history,
    d,
    age,
    gaps: gaps.length,
    fresh,
    missing,
    violations,
    warnings,
    passed,
    status,
    groups: [...groups],
    resetAt: next(now),
    today,
    inactive,
  };
}
