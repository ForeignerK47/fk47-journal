import { db, propAccounts } from "@/db";
import { and, eq, isNotNull } from "drizzle-orm";
import { firmFloors, session, et, limits, type ObjectiveInput } from "@/lib/ftm";
const market = et();
export function observeFirm(id: string, at: number, balance: number, equity: number) {
  const sql = db.$client;
  const source = sql
    .prepare(
      "select size_minor/100.0 size,json_extract(profile,'$.plan') plan from prop_accounts where journal_account_id=? and status='active' and archived=0 and profile is not null",
    )
    .get(id) as { size: number; plan: string } | undefined;
  if (!source) return;
  const rules = limits(source.plan as ObjectiveInput["profile"]["plan"], "funded");
  const cap = rules.lock
    ? source.size + (source.size * rules.total) / 100
    : Number.MAX_SAFE_INTEGER;

  const key = session(at);
  const anchor = market.stamp(at).endsWith("17:00") ? Math.max(balance, equity) : null;
  sql
    .prepare(
      `insert into firm_sessions(account,day,anchor,high,low,draw) values(?,?,?,?,?,?)
 on conflict(account,day) do update set high=max(high,excluded.high),low=min(low,excluded.low),draw=max(draw,min(high,?)-excluded.low,excluded.draw)`,
    )
    .run(
      id,
      key,
      anchor,
      balance,
      Math.min(balance, equity),
      Math.max(0, Math.min(cap, balance) - equity),
      cap,
    );
}
export function objectiveInput(id: string): ObjectiveInput | undefined {
  const p = db
    .select()
    .from(propAccounts)
    .where(
      and(
        eq(propAccounts.journalAccountId, id),
        eq(propAccounts.status, "active"),
        eq(propAccounts.archived, false),
        isNotNull(propAccounts.profile),
      ),
    )
    .get();
  if (!p?.profile || !p.sizeMinor) return;
  const sql = db.$client,
    profile = p.profile,
    size = p.sizeMinor / 100,
    day = session(Date.now()),
    r = limits(profile.plan, p.program);
  const payout = sql
    .prepare(
      "select sum(status='completed') rewards,max(case when status='completed' then occurred_on end) paidOn,max(status in ('requested','approved')) pending from prop_entries where account_id=? and kind='payout' and voided=0",
    )
    .get(p.id) as { paidOn: string | null; pending: number; rewards: number | null };
  const start = profile.cycle || p.openedOn;
  const sessions = sql
    .prepare("select * from firm_sessions where account=? and day>=? order by day")
    .all(id, p.openedOn) as {
    day: string;
    anchor: number | null;
    low: number;
    high: number;
    draw: number;
  }[];
  let high = size,
    breach = "",
    anchor: number | null = null,
    low: number | null = null;
  for (const s of sessions) {
    const base = profile.resetDate === s.day && profile.reset ? profile.reset : s.anchor;
    if (s.day === day) {
      anchor = base;
      low = s.low;
    }
    if (!r.two && !r.lock && s.day < start) continue;
    const { overall, raw } = firmFloors(r, size, high, base);
    if (raw != null && s.low <= raw) breach = "Daily loss · " + s.day;
    if (
      s.low <= overall ||
      (!r.two && s.draw >= (size * r.total) / 100 && (!r.lock || s.low <= size))
    )
      breach = "Overall loss · " + s.day;
    high = Math.max(high, s.high);
  }
  return {
    name: p.name,
    firm: p.firm,
    currency: p.currency,
    program: p.program as ObjectiveInput["program"],
    openedOn: p.openedOn,
    profile,
    size,
    rewards: payout.rewards ?? 0,
    pending: !!payout.pending,
    paidOn: payout.paidOn,
    session: day,
    high,
    anchor,
    low,
    breach,
  };
}
