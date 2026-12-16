import { clock, type Feed } from "./risk";
import { consistencyGap, recoveredReset } from "./account-rules";
import type { PropAccount } from "./prop-firms";
export const firmName = "Funded Trader Markets";
export const plans = {
  plus: "2-Step Plus",
  addon: "2-Step Plus · 90% add-on",
  nitro: "1-Step Nitro",
  standard: "Instant Standard",
  pro: "Instant Pro",
  instant: "Instant Plus",
};
export type Plan = keyof typeof plans;
export type Profile = {
  plan: Plan;
  cycle: string;
  peak: number;
  reset: number;
  resetDate: string;
  previousFast: number;
  shieldCount: number;
};
export const blankProfile: Profile = {
  plan: "plus",
  cycle: "",
  peak: 0,
  reset: 0,
  resetDate: "",
  previousFast: 0,
  shieldCount: 0,
};
export function stages(plan: Plan) {
  return plan === "plus" || plan === "addon"
    ? ["evaluation", "verification", "funded"]
    : plan === "nitro"
      ? ["evaluation", "funded"]
      : ["instant_funded"];
}
export function limits(plan: Plan, program: string) {
  const funded = program === "funded" || program === "instant_funded",
    two = plan === "plus" || plan === "addon",
    instant = program === "instant_funded";
  return {
    funded,
    two,
    profit: funded ? 1 : two ? (program === "evaluation" ? 8 : 5) : 10,
    days: funded ? 5 : two ? 3 : 0,
    consistency: two ? 0 : instant ? 15 : funded ? 45 : 50,
    daily: instant ? 3 : 4,
    total: two ? 10 : plan === "pro" ? 3 : plan === "standard" ? 5 : 6,
    shield: plan === "addon" || plan === "instant" || (two && funded),
    lock: plan === "nitro" || plan === "instant",
  };
}
export function firmFloors(
  r: ReturnType<typeof limits>,
  size: number,
  high: number,
  reset: number | null,
) {
  const distance = (size * r.total) / 100;
  const locked = r.lock && high >= size + distance - 1e-8;
  const overall = r.two ? size - distance : locked ? size : Math.max(size, high) - distance;
  const raw = reset == null ? null : reset - (size * r.daily) / 100;
  return { overall, locked, raw, daily: raw == null ? null : Math.max(raw, overall) };
}
export type ObjectiveInput = Pick<
  PropAccount,
  "name" | "firm" | "currency" | "program" | "openedOn"
> & {
  breach?: string;
  rewards?: number;
  profile: Profile;
  size: number;
  pending: boolean;
  paidOn: string | null;
  high: number;
  anchor: number | null;
  session: string;
  low: number | null;
};
const market = clock("America/New_York", "17:00");
export const et = () => market;
// Dates in the UI label a session by its closing date.
export function session(at: number) {
  return new Date(Date.parse(et().day(at)) + 86400000).toISOString().slice(0, 10);
}
export function objectives(a: Feed, p: ObjectiveInput, now: number, stale: boolean) {
  const { profile: f, size } = p,
    r = limits(f.plan, p.program),
    today = session(now);
  const rows: { label: string; detail: string; ok: boolean | null; advisory: boolean }[] = [];
  const check = (label: string, detail: string, ok: boolean | null, advisory = false) =>
    rows.push({ label, detail, ok, advisory });
  const cash = new Intl.NumberFormat("en-US", { style: "currency", currency: p.currency }).format;
  const date = et(),
    day = (t: string) =>
      new Date(Date.parse(date.day(Date.parse(t))) + 86400000).toISOString().slice(0, 10);
  const start = f.cycle || p.openedOn;
  const days = new Set<string>(),
    daily = new Map<string, number>();
  let last = p.openedOn,
    fast = 0;
  for (const t of a.trades) {
    const opened = day(t.openedAt);
    if (opened >= start && opened <= today) days.add(opened);
    if (opened > last) last = opened;
    if (!t.closedAt) continue;
    const closed = day(t.closedAt);
    if (closed < start || closed > today) continue;
    if (closed > last) last = closed;
    const voided = t.netPnl > 0 && Date.parse(t.closedAt) - Date.parse(t.openedAt) < 60000;
    if (voided) fast += t.netPnl;
    daily.set(closed, (daily.get(closed) ?? 0) + (r.funded && voided ? 0 : t.netPnl));
  }
  // Broker deal cash books entry commissions on the day paid. Exclude short winners once.
  // Cash rows arrive in broker execution order. Use the reconstructed peak only
  // when the entire ledger reconciles and there has been no withdrawal.
  let running = size,
    peak = size;
  if (a.commissions?.length) {
    daily.clear();
    for (const t of a.commissions) {
      const d = day(t.at);
      if (d >= start && d <= today) {
        daily.set(d, (daily.get(d) ?? 0) + (t.cash ?? 0));
        running += t.cash ?? NaN;
        peak = Math.max(peak, running);
      }
    }
    if (r.funded && fast)
      for (const t of a.trades) {
        if (
          !t.closedAt ||
          t.netPnl <= 0 ||
          Date.parse(t.closedAt) - Date.parse(t.openedAt) >= 60000
        )
          continue;
        const d = day(t.closedAt);
        if (d >= start && d <= today) daily.set(d, (daily.get(d) ?? 0) - t.netPnl);
      }
  }
  const net = [...daily.values()].reduce((v, x) => v + x, 0),
    best = Math.max(0, ...daily.values()),
    goal = (size * r.profit) / 100;
  const balance = a.s?.balance,
    equity = a.s?.equity;
  const live = !stale && balance != null && equity != null;
  const credited = live ? Math.min(net, balance - size) : net;
  if (paidMismatch())
    check("History", "Reconcile deal cash and broker balance before checking eligibility", null);
  function paidMismatch() {
    return (
      live &&
      balance != null &&
      !p.paidOn &&
      !f.cycle &&
      Math.abs(balance - size - net - (r.funded ? fast : 0)) > 0.015
    );
  }
  if (p.breach) check("Observed limit touch", p.breach + " · verify with firm", false);
  if (a.initial !== size || a.currency !== p.currency)
    check("Account size", "Match starting balance and currency in Accounts", null);
  if (!live || !a.full) check("MT5", "Fresh balance, equity and full history required", null);
  if (r.funded && p.paidOn && (!f.cycle || f.cycle <= p.paidOn))
    check("Reward cycle", "Set the first session after the last reward in Accounts", null);
  if (p.pending) check("Payout request", "Awaiting settlement in Prop firms", false);
  const short = Math.max(0, goal - credited);
  check(
    r.funded ? "Minimum reward profit" : "Profit target",
    cash(credited) +
      " / " +
      cash(goal) +
      " · " +
      r.profit +
      "%" +
      (short > 1e-7 ? " · " + cash(short) + " left" : ""),
    short < 1e-7,
  );
  const n = r.funded
    ? [...daily.values()].filter((v) => v + 1e-7 >= size * 0.005).length
    : days.size;
  if (r.days)
    check(
      r.funded ? "Qualifying days" : "Trading days",
      n +
        " / " +
        r.days +
        (r.funded ? " · ≥ " + cash(size * 0.005) + " per day" : " · trade opened") +
        (n < r.days ? " · " + (r.days - n) + " left" : ""),
      n >= r.days,
    );
  if (r.consistency) {
    const gap = consistencyGap(best, credited, r.consistency);
    check(
      "Best day share",
      (credited > 0 ? ((best / credited) * 100).toFixed(2) + "%" : "—") +
        " / " +
        r.consistency +
        "%" +
        (gap ? " · " + cash(gap) + " more if best day holds" : ""),
      gap === 0 && credited > 0,
    );
  }
  if (r.funded)
    check(
      "Open positions",
      live ? a.s!.positions.length + " open · all must be closed" : "Awaiting MT5",
      live ? a.s!.positions.length === 0 : null,
    );
  // A partial exit held past reset may invalidate rewards. Group same-symbol entries within 15 minutes for review.
  const exits = new Map<string, number>(),
    end = new Map<string, number>();
  const grouped = new Map<string, { at: number; key: string }>();
  for (const t of a.trades) {
    const at = Date.parse(t.openedAt);
    if (day(t.openedAt) < start) continue;
    let g = grouped.get(t.symbol);
    if (!g || at - g.at > 900000) {
      g = { at, key: t.symbol + ":" + at };
      grouped.set(t.symbol, g);
    }
    const close = t.closedAt ? Date.parse(t.closedAt) : now;
    if (t.closedAt) exits.set(g.key, Math.min(exits.get(g.key) ?? Infinity, close));
    end.set(g.key, Math.max(end.get(g.key) ?? 0, close));
  }
  if ([...exits].some(([k, t]) => date.day(t) !== date.day(end.get(k)!)))
    check("Partial close", "Review grouped exits across sessions with FTM", null);
  const current = live ? Math.min(balance, equity) : null;
  const observed =
    f.resetDate === today && f.reset ? f.reset : p.session === today ? p.anchor : null;
  const base =
    observed ??
    (live &&
    !p.paidOn &&
    !f.cycle &&
    !paidMismatch() &&
    a.initial === size &&
    a.currency === p.currency
      ? recoveredReset(a, date.day, date.day(now), true)
      : null);
  const reconciled =
    live &&
    a.full &&
    !p.paidOn &&
    !f.cycle &&
    a.initial === size &&
    a.currency === p.currency &&
    Math.abs(running - balance) < 0.005 &&
    !!a.commissions?.length;
  const high = Math.max(size, p.high, f.peak, balance ?? 0, reconciled ? peak : 0);
  const { overall, locked, raw, daily: effective } = firmFloors(r, size, high, base);
  if (
    !r.two &&
    !locked &&
    !reconciled &&
    !f.peak &&
    p.openedOn < today &&
    p.high === size &&
    net > 0 &&
    start !== today
  )
    check("Balance peak", "Confirm prior high in Accounts if earlier sessions are missing", null);
  // Never compare a morning low with a trailing floor raised later in the day.
  // Historical breaches use the level in force at the time of the observation.
  function loss(label: string, threshold: number | null, pastTouch: boolean, note: string) {
    if (threshold == null || current == null)
      return check(
        label,
        threshold == null
          ? "Enter the higher 5 pm ET balance or equity in Accounts"
          : "Waiting for MT5",
        null,
      );
    const touched = pastTouch || current <= threshold + 1e-8;
    check(
      label,
      cash(threshold) +
        " floor" +
        note +
        " · " +
        (touched ? "limit reached" : cash(current - threshold) + " left"),
      !touched,
    );
  }
  const overallTouch = p.breach?.startsWith("Overall loss") ?? false;
  const dailyTouch = raw != null && p.session === today && p.low != null && p.low <= raw;
  loss(
    "Daily loss · " + r.daily + "%",
    effective,
    dailyTouch || p.breach === "Overall loss · " + today,
    raw != null && raw < overall ? " (overall limit)" : observed == null ? " (reconstructed)" : "",
  );
  loss(
    (r.two ? "Static" : "Trailing") + " loss · " + r.total + "%",
    overall,
    overallTouch,
    locked ? " (locked)" : "",
  );
  if (r.shield) {
    if (!r.funded && f.shieldCount >= 2)
      check("Shield violations", "Second confirmed violation fails the evaluation", false);

    const cap = (f.plan === "instant" ? (balance ?? size) : size) * 0.01;
    check(
      "Shield · 1% floating loss",
      live
        ? cash(Math.max(0, balance - equity)) +
            " / " +
            cash(cap) +
            (r.funded
              ? balance - equity >= cap
                ? " · check split"
                : ""
              : " · " + f.shieldCount + " of 2 violations")
        : "Waiting for MT5",
      live ? balance - equity < cap : null,
      true,
    );
  }
  if (r.funded) check("Under one minute", cash(fast) + " profit excluded", fast === 0, true);
  else {
    const total = fast + (p.program === "verification" ? f.previousFast : 0),
      cap = 0.2 * (r.two ? size * 0.13 : Math.max(0, net));
    check("Under one minute", cash(total) + " / " + cash(cap) + " allowed", total <= cap + 1e-7);
  }
  const idle = Math.floor((Date.parse(today) - Date.parse(last)) / 86400000);
  check("Inactivity", idle + " / 30 days", idle < 30);
  const share = !r.funded
    ? ""
    : f.plan === "nitro"
      ? "90% on the first $10,000, then 80% · free accounts 80%"
      : r.shield
        ? (f.shieldCount
            ? Math.max(20, 60 - 10 * f.shieldCount)
            : f.plan === "addon"
              ? 90
              : f.plan === "plus"
                ? 70
                : 80) +
          "% trader share · " +
          f.shieldCount +
          " confirmed Shield violations"
        : Math.min(80, 50 + 10 * (p.rewards ?? 0)) +
          "% trader share · reward " +
          ((p.rewards ?? 0) + 1);
  const required = rows.filter((x) => !x.advisory);
  return {
    share,
    rows,
    net: credited,
    best,
    consistency: r.consistency,
    ready: required.every((x) => x.ok === true),
    unknown: required.some((x) => x.ok == null),
    funded: r.funded,
  };
}
