import { expect, it } from "vitest";
import { analyze, clock, defaults, position, size, sum, type Feed } from "../src/lib/risk";
import { validateMt5Snapshot } from "../src/server/mt5-snapshot";
const now = Date.parse("2026-12-13T01:00Z");
const p = {
  id: "1",
  symbol: "ABC",
  quantity: 1,
  entry: 100,
  price: 105,
  profit: 50,
  sl: 90,
  tp: 120,
  side: "buy",
  slCash: -100,
  tpCash: 200,
  quoteAge: 2,
  perUnit: 10,
};
const feed: Feed = {
  revision: 1,
  id: "a",
  currency: "USD",
  offset: 0,
  name: "A",
  initial: 10000,
  config: { ...defaults, daily: 500, total: 1000, verified: true },
  s: { balance: 10000, equity: 10050, positions: [p], margin: 100, serverTime: now / 1000 },
  trades: [],
  events: [],
  first: {},
  full: now,
  samples: [
    {
      quotes: "{}",
      first_at: now - 3600000,
      start_balance: 10000,
      start_equity: 10100,
      at: now,
      high: 10300,
      low: 9880,
      equity: 10050,
      balance: 10000,
      margin: 100,
      risk: 150,
      gap: 0,
    },
  ],
};
it("separates floating profit from entry and remaining risks", () => {
  expect(position(p)).toMatchObject({ risk: 100, down: 150, remainingRR: 1, exposure: 1050 });
  expect(position({ ...p, sl: 101, slCash: 10 })).toMatchObject({ down: 40, risk: 0, locked: 10 });
  expect(position({ ...p, side: "sell", price: 95, sl: 110, tp: 80 })).toMatchObject({
    down: 150,
    risk: 100,
  });
});
it("propagates unknowns for absent, crossed and stale stops", () => {
  for (const a of [{ sl: 0 }, { sl: 107 }, { slCash: undefined }, { quoteAge: 120 }])
    expect(sum([0, position({ ...p, ...a }).down])).toBeNull();
  expect(sum([])).toBe(0);
});
it("handles thresholds, peaks, overrides and personal floors", () => {
  expect(analyze(feed, now)).toMatchObject({
    status: "Within observed limits",
    buffer: 550,
    overall: 1050,
    give: 250,
  });
  expect(
    analyze(
      {
        ...feed,
        config: { ...feed.config, basis: "Higher", personal: 200, trail: "Equity", peak: 10400 },
      },
      now,
    ),
  ).toMatchObject({ buffer: 150, overall: 650 });
  expect(
    analyze({ ...feed, config: { ...feed.config, reference: 10300, date: "2026-12-13" } }, now)
      .buffer,
  ).toBe(250);
});
it("never signals healthy after missed reset or stale feed", () => {
  expect(analyze(feed, now + 60000).status).toBe("Unknown");
  expect(
    analyze({ ...feed, samples: [{ ...feed.samples[0]!, first_at: now }] }, now).buffer,
  ).toBeNull();
  expect(analyze({ ...feed, samples: [{ ...feed.samples[0]!, low: 9450 }] }, now).status).toBe(
    "Limit reached",
  );
});
it("respects broker day boundaries and DST", () => {
  const c = clock("America/New_York", "17:00");
  expect(c.day(Date.parse("2026-03-08T20:59Z"))).toBe("2026-03-07");
  expect(c.day(Date.parse("2026-03-08T21:00Z"))).toBe("2026-03-08");
});
it("rounds down to valid lot steps with fees", () => {
  expect(size(100, 100, 99, 100, 0.01, 0.01, 5, 1)?.lots).toBe(0.99);
  expect(size(0.1, 100, 99, 100, 0.01, 0.01, 5, 0)).toBeNull();
  expect(size(100, 99, 99, 100, 0.01, 0.01, 5, 0)).toBeNull();
});
it("rejects invalid extended numbers and drops unexpected keys", () => {
  expect(() => validateMt5Snapshot({ ...feed.s, margin: "1" })).toThrow();
  expect(validateMt5Snapshot({ ...feed.s, extra: 1 })).toEqual(feed.s);
});
