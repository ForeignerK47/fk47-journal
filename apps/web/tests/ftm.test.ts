import { describe, it, expect } from "vitest";
import {
  blankProfile,
  firmName,
  objectives,
  session,
  limits,
  firmFloors,
  stages,
  type ObjectiveInput,
} from "../src/lib/ftm";
import type { Feed } from "../src/lib/risk";
const now = Date.parse("2026-04-06T18:00:00Z");
const profile: ObjectiveInput = {
  profile: blankProfile,
  name: "Test",
  firm: firmName,
  currency: "USD",
  size: 25000,
  program: "funded",
  openedOn: "2026-04-01",
  pending: false,
  paidOn: null,
  high: 25625,
  session: session(now),
  anchor: 25625,
  low: 25625,
};
const trades = Array.from({ length: 5 }, (_, i) => ({
  key: String(i),
  quantity: 1,
  symbol: "EURUSD",
  openedAt: "2026-04-0" + (i + 1) + "T15:00:00Z",
  closedAt: "2026-04-0" + (i + 1) + "T15:01:00Z",
  netPnl: 125,
}));
const feed = {
  currency: "USD",
  initial: 25000,
  trades,
  s: { balance: 25625, equity: 25625, positions: [] },
  full: now,
} as unknown as Feed;
describe("FTM checklist", () => {
  it("observes the ET day boundary during both standard and daylight time", () => {
    expect(session(Date.parse("2026-01-02T21:59Z"))).toBe("2026-01-02");
    expect(session(Date.parse("2026-01-02T22:00Z"))).toBe("2026-01-03");
    expect(session(Date.parse("2026-04-02T21:00Z"))).toBe("2026-04-03");
  });
  it("selects only applicable phases and limits", () => {
    expect(limits("plus", "evaluation")).toMatchObject({ days: 3, profit: 8, shield: false });
    expect(limits("addon", "verification")).toMatchObject({ profit: 5, shield: true });
    expect(stages("nitro")).not.toContain("verification");
    expect(limits("nitro", "evaluation")).toMatchObject({ profit: 10, consistency: 50, days: 0 });
    expect(limits("nitro", "funded").consistency).toBe(45);
    expect(stages("standard")).toEqual(["instant_funded"]);
    expect(limits("pro", "instant_funded")).toMatchObject({
      consistency: 15,
      total: 3,
      daily: 3,
      lock: false,
    });
    expect(limits("instant", "instant_funded").lock).toBe(true);
  });
  it("requires five 0.5% days after fees, a current feed and no open trades", () => {
    expect(objectives(feed, profile, now, false).ready).toBe(true);
    expect(objectives(feed, profile, now, true).ready).toBe(false);
    expect(
      objectives({ ...feed, s: { ...feed.s!, positions: [{} as never] } }, profile, now, false)
        .ready,
    ).toBe(false);
    const commissions = trades.map((t, i) => ({
      positionId: t.key,
      at: t.closedAt,
      cash: 125 - (i === 0 ? 1 : 0),
      paid: i === 0 ? 1 : 0,
    }));
    const row = objectives({ ...feed, commissions }, profile, now, false).rows.find(
      (x) => x.label === "Qualifying days",
    );
    expect(row?.detail).toContain("4 / 5");
  });
  it("excludes fast funded winners, respects payout cycles, handles stale resets", () => {
    const quick = trades.map((t) => ({ ...t, closedAt: t.openedAt }));
    expect(objectives({ ...feed, trades: quick }, profile, now, false).net).toBe(0);
    for (const override of [
      { paidOn: "2026-04-03" },
      { pending: true },
      { anchor: null },
      { low: 24625 },
      { profile: { ...blankProfile, cycle: "2026-04-02" } },
    ])
      expect(objectives(feed, { ...profile, ...override }, now, false).ready).toBe(false);
  });
  it("uses peak balance with a capped Nitro floor and guards a missing reset", () => {
    const p = { ...profile, profile: { ...blankProfile, plan: "nitro" as const }, high: 28000 };
    expect(
      objectives(feed, p, now, false).rows.find((x) => x.label.includes("Trailing"))?.detail,
    ).toContain("$25,000.00");
    expect(objectives(feed, { ...p, anchor: null }, now, false).unknown).toBe(true);
    expect(
      objectives(
        feed,
        { ...p, anchor: null, profile: { ...p.profile, resetDate: p.session, reset: 25500 } },
        now,
        false,
      ).ready,
    ).toBe(true);
  });
});
it("shows Shield penalties without treating a reduced payout split as a hard breach", () => {
  const result = objectives(
    feed,
    { ...profile, profile: { ...blankProfile, shieldCount: 2 } },
    now,
    false,
  );
  expect(result.share).toContain("40%");
  expect(result.ready).toBe(true);
  expect(
    objectives(
      feed,
      {
        ...profile,
        program: "evaluation",
        profile: { ...blankProfile, plan: "addon", shieldCount: 2 },
      },
      now,
      false,
    ).rows.find((x) => x.label === "Shield violations")?.ok,
  ).toBe(false);
});

it("recovers a flat ET reset from settled deals without inferring overnight equity", () => {
  const a = {
    ...feed,
    commissions: trades.map((t) => ({ at: t.closedAt, positionId: t.key, paid: 0, cash: 125 })),
  };
  const noReset = { ...profile, anchor: null };
  const daily = (data: Feed) =>
    objectives(data, noReset, now, false).rows.find((row) => row.label.startsWith("Daily loss"))!
      .detail;
  expect(daily(a)).toContain("$24,625.00 floor (reconstructed)");
  expect(daily({ ...a, s: { ...a.s!, balance: 25600 } })).toContain("Enter the higher");
  expect(daily({ ...a, trades: [...trades, { ...trades[0]!, closedAt: null }] })).toContain(
    "Enter the higher",
  );
});

it.each([
  ["nitro", 25600, 25000, 600],
  ["nitro", 26200, 25200, 1000],
  ["instant", 25600, 25000, 600],
  ["instant", 26200, 25450, 750],
] as const)("applies the locked %s limit at reset %s", (plan, anchor, expected, left) => {
  const data = { ...feed, s: { ...feed.s!, balance: anchor, equity: anchor } };
  const result = objectives(
    data,
    {
      ...profile,
      program: plan === "nitro" ? "funded" : "instant_funded",
      high: 26500,
      low: anchor === 25600 ? 24950 : anchor,
      anchor,
      profile: { ...blankProfile, plan },
    },
    now,
    false,
  );
  const money = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
  const daily = result.rows.find((x) => x.label.startsWith("Daily loss"))!;
  expect(daily.detail).toContain(money.format(expected) + " floor");
  expect(daily.detail).toContain(money.format(left) + " left");
  expect(daily.ok).toBe(true);
  expect(result.rows.find((x) => x.label.startsWith("Trailing"))?.detail).toContain(
    "$25,000.00 floor (locked)",
  );
});

it("covers every FTM plan and phase including pre-lock trailing and static limits", () => {
  for (const plan of ["plus", "addon", "nitro", "instant", "standard", "pro"] as const) {
    for (const stage of stages(plan)) {
      const rule = limits(plan, stage);
      const instant = stage === "instant_funded",
        two = plan === "plus" || plan === "addon";
      const overall = {
        plus: 22500,
        addon: 22500,
        nitro: 25000,
        instant: 25000,
        standard: 25750,
        pro: 26250,
      }[plan];
      expect(firmFloors(rule, 25000, 27000, 23000)).toMatchObject({ overall, daily: overall });
      expect(firmFloors(rule, 25000, 27000, 28000).daily).toBe(instant ? 27250 : 27000);
      expect(firmFloors(rule, 25000, 27000, null).daily).toBeNull();
      if (rule.lock)
        expect(firmFloors(rule, 25000, 26499, 25500)).toMatchObject({
          overall: 24999,
          daily: 24999,
          locked: false,
        });
      expect(rule.days).toBe(rule.funded ? 5 : two ? 3 : 0);
      expect(rule.profit).toBe(rule.funded ? 1 : stage === "verification" ? 5 : two ? 8 : 10);
      expect(rule.consistency).toBe(two ? 0 : instant ? 15 : rule.funded ? 45 : 50);
    }
  }
});
it("retains a peak reached offline even after realized losses, and checks equity at the boundary", () => {
  const data = {
    ...feed,
    commissions: [
      { at: trades[0]!.closedAt, positionId: "1", cash: 1500, paid: 0 },
      { at: trades[1]!.closedAt, positionId: "2", cash: -900, paid: 0 },
    ],
    s: { ...feed.s!, balance: 25600, equity: 25000 },
  };
  const result = objectives(
    data,
    { ...profile, anchor: 25600, profile: { ...blankProfile, plan: "nitro" } },
    now,
    false,
  );
  expect(result.rows.find((r) => r.label.startsWith("Daily loss"))).toMatchObject({
    ok: false,
    detail: "$25,000.00 floor (overall limit) · limit reached",
  });
  expect(result.ready).toBe(false);
});
