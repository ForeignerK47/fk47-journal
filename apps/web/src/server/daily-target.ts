import { clock, type Rules } from "@/lib/risk";
import { brokerFormatter } from "./mt5-time";
import type { Mt5Binding } from "./mt5-connections";

export function sessionStart(zone: string, reset: string, now: number) {
  const { day } = clock(zone, reset);
  const today = day(now);
  let hi = Math.floor(now / 60000),
    lo = hi - 36 * 60;
  while (hi - lo > 1) {
    const mid = Math.floor((hi + lo) / 2);
    if (day(mid * 60000) === today) hi = mid;
    else lo = mid;
  }
  return hi * 60000;
}
export function brokerSeconds(t: number, b: Pick<Mt5Binding, "offset" | "zone">) {
  if (!b.zone) return Math.floor(t / 1000) + b.offset * 60;
  const p = Object.fromEntries(
    brokerFormatter(b.zone)
      .formatToParts(t)
      .map((x) => [x.type, Number(x.value)]),
  );
  return Date.UTC(p.year!, p.month! - 1, p.day!, p.hour!, p.minute!, p.second!) / 1000;
}
export function dailyHeader(c: Rules, b: Mt5Binding, now: number) {
  if (!c.target && !c.milestoneLoss) return "0";
  const start = sessionStart(c.zone, c.reset, now);
  const end = Math.round(clock(c.zone, c.reset).next(now) / 60000) * 60000;
  return [
    brokerSeconds(start, b),
    brokerSeconds(end, b),
    c.target,
    start / 1000,
    c.milestoneLoss || 0,
  ].join("|");
}
