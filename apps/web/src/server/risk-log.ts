import { observeFirm } from "./ftm";
import { sessionStart } from "./daily-target";
import { floors } from "@/lib/account-rules";
import { db } from "@/db";
import {
  clock,
  type Monitor,
  type Rules,
  position,
  sum,
  type Snapshot,
  type Observation,
  type First,
} from "@/lib/risk";
export function recordRisk(
  account: string,
  s: Snapshot,
  full: boolean,
  at = Date.now(),
  heartbeat = false,
) {
  observeFirm(account, at, s.balance, s.equity);
  const sql = db.$client,
    minute = Math.floor(at / 60000);
  const old = sql.prepare("select * from risk_state where account=?").get(account) as
    | {
        positions: string | null;
        events: string | null;
        monitor: string | null;
        config: string | null;
      }
    | undefined;
  const prior: Record<string, First & { sl: number; tp: number; volume: number; side: string }> =
    JSON.parse(old?.positions || "{}");
  const events: Observation[] = JSON.parse(old?.events || "[]");
  const ps = s.positions.map(position);
  const current = Object.fromEntries(
    ps.map((p) => {
      const last = prior[p.id],
        prev = last?.side === p.side ? last : null;
      const add = (action: string) =>
        events.push({
          at,
          id: p.id,
          symbol: p.symbol,
          action,
          volume: p.quantity,
          sl: p.sl,
          tp: p.tp,
          risk: p.risk,
          price: p.price,
        });
      if (!prev) add(last ? "Reversed" : "First seen");
      else {
        if (prev.sl !== p.sl)
          add(
            !p.sl
              ? "Removed stop"
              : !prev.sl
                ? "Added stop"
                : (p.sl - prev.sl) * p.sign > 0
                  ? "Tightened"
                  : "Widened",
          );
        if (prev.tp !== p.tp) add("Target changed");
        if (prev.volume !== p.quantity)
          add(prev.volume > p.quantity ? "Partial close" : "Added volume");
      }
      return [
        p.id,
        {
          at: prev?.at ?? at,
          risk: prev ? prev.risk : p.risk,
          reward: prev ? prev.reward : p.tpValue,
          sl: p.sl,
          tp: p.tp,
          volume: p.quantity,
          side: p.side,
        },
      ];
    }),
  );
  for (const id of Object.keys(prior))
    if (!current[id])
      events.push({
        at,
        id,
        action: "No longer open",
        symbol:
          events
            .slice()
            .reverse()
            .find((x) => x.id === id)?.symbol ?? id,
        volume: 0,
        sl: 0,
        tp: 0,
        risk: 0,
      });
  const previous = sql
    .prepare("select at,balance from risk_log where account=? order by minute desc limit 1")
    .get(account) as { at: number; balance: number } | undefined;
  // Keep observed high water marks and threshold crossings beyond the minute chart.
  const rules: Rules | null = JSON.parse(old?.config || "null");
  let monitor: Monitor | null = JSON.parse(old?.monitor || "null");
  if (rules) {
    const { day, stamp } = clock(rules.zone, rules.reset);
    const key = day(at);
    const start = (
      sql.prepare("select initial_balance from accounts where id=?").get(account) as {
        initial_balance: number;
      }
    ).initial_balance;
    const same = monitor?.day === key;
    const balance = s.balance,
      equity = s.equity;
    const base =
      rules.date === key && rules.reference
        ? rules.reference
        : same
          ? monitor!.base
          : stamp(at).slice(-5) !== rules.reset
            ? null
            : rules.basis === "Balance"
              ? balance
              : rules.basis === "Equity"
                ? equity
                : Math.max(balance, equity);
    // Deal cash uses the broker gross result and the original combined fee exactly once.
    const cashToday =
      heartbeat && same && monitor?.cashToday != null
        ? monitor.cashToday
        : (
            sql
              .prepare(
                `select coalesce(sum(coalesce(json_extract(import_metadata_json,'$.reportedGrossPnl'),0)-fee),0) as net from executions where account_id=? and source='sync' and executed_at>=?`,
              )
              .get(account, new Date(sessionStart(rules.zone, rules.reset, at)).toISOString()) as {
              net: number;
            }
          ).net;
    const reached =
      rules.target > 0 &&
      ((same && monitor?.reached === rules.target) ||
        (s.floating != null && cashToday + s.floating + 1e-8 >= rules.target) ||
        (s.triggerTarget === rules.target &&
          s.triggerStart === sessionStart(rules.zone, rules.reset, at) / 1000));
    monitor = {
      cashToday,
      reached: reached ? rules.target : 0,

      day: key,
      base,
      high: Math.max(monitor?.high ?? start, equity, rules.peak),
      endHigh: Math.max(
        monitor?.endHigh ?? start,
        same ? start : (monitor?.lastBalance ?? start),
        rules.peak,
      ),
      highBalance: Math.max(
        monitor?.highBalance ?? 0,
        monitor?.lastBalance ?? 0,
        previous?.balance ?? 0,
        balance,
      ),
      lastBalance: balance,
      highDay: Math.max(same ? monitor!.highDay : equity, equity),
      lowDay: Math.min(same ? monitor!.lowDay : equity, equity),
      gap: !!monitor?.gap || !!(previous && at - previous.at > rules.stale * 1000),
      breaches: monitor?.breaches ?? [],
    };
    if (rules.verified) {
      const record = (kind: string, floor: number) => {
        if (equity <= floor && !monitor!.breaches.some((x) => x.day === key && x.kind === kind))
          monitor!.breaches.push({ at, day: key, kind, floor, equity });
      };
      const limits = floors(rules, start, monitor, key, balance);
      if (limits.daily != null) record("Daily", limits.daily);
      if (base != null && rules.personal) record("Personal", base - rules.personal);
      if (limits.overall != null) record("Overall", limits.overall);
    }
  }
  sql
    .prepare(
      `insert into risk_log values(?,?,?,?,?,?,?,?,?,?,?,?,?,?) on conflict(account,minute) do update set at=excluded.at,balance=excluded.balance,equity=excluded.equity,high=max(high,excluded.high),low=min(low,excluded.low),margin=excluded.margin,risk=excluded.risk,quotes=excluded.quotes,gap=max(gap,excluded.gap)`,
    )
    .run(
      account,
      minute,
      at,
      at,
      s.balance,
      s.equity,
      s.equity,
      s.equity,
      s.balance,
      s.equity,
      s.margin ?? null,
      sum(ps.map((p) => p.down)),
      previous ? at - previous.at : 0,
      JSON.stringify(
        Object.fromEntries(
          ps
            .filter((p) => p.price && p.quoteAge != null && p.quoteAge <= 60)
            .map((p) => [p.symbol, p.price]),
        ),
      ),
    );
  sql
    .prepare(
      `insert into risk_state(account,full_sync,positions,events,monitor) values(?,?,?,?,?) on conflict(account) do update set monitor=excluded.monitor,full_sync=coalesce(excluded.full_sync,full_sync),positions=excluded.positions,events=excluded.events`,
    )
    .run(
      account,
      full ? at : null,
      JSON.stringify(current),
      JSON.stringify(events.slice(-500)),
      JSON.stringify(monitor),
    );
  if (full)
    sql
      .prepare("delete from risk_log where account=? and minute<?")
      .run(account, minute - 60 * 24 * 90);
}
