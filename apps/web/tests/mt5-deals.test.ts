import { describe, expect, it } from "vitest";
import { mapMt5Deals } from "../src/server/mt5-deals";
const deal = (ticket: string, overrides = {}) => ({
  ticket,
  position: "10",
  symbol: "XAUUSD",
  side: "buy",
  entry: "in",
  time: 1700000000000,
  volume: 1,
  price: 2000,
  fee: 2,
  profit: 0,
  ...overrides,
});
describe("MT5 deal mapping", () => {
  it("keeps independent hedged positions and broker profit", () => {
    const rows = mapMt5Deals(
      [
        deal("1"),
        deal("2", { position: "20", side: "sell" }),
        deal("3", { side: "sell", entry: "out", volume: 0.5, profit: 75, time: 1700000001000 }),
      ],
      0,
    );
    expect(rows[0]?.importMetadata?.group).not.toBe(rows[1]?.importMetadata?.group);
    expect(rows[2]?.importMetadata?.reportedGrossPnl).toBe(75);
    expect(rows[2]?.fee).toBe(2);
  });
  it("sorts tickets deterministically and preserves ordering on backfill", () => {
    const a = deal("2"),
      b = deal("1", { position: "20" });
    expect(mapMt5Deals([a, b], 0)).toEqual(mapMt5Deals([b, a], 0));
    expect(mapMt5Deals([a], 0)[0]).toEqual(mapMt5Deals([b, a], 0)[1]);
  });
  it("rejects missing openings, duplicate tickets and invalid reversals", () => {
    expect(() => mapMt5Deals([deal("1", { entry: "out" })], 0)).toThrow();
    expect(() => mapMt5Deals([deal("1"), deal("1")], 0)).toThrow();
    expect(() =>
      mapMt5Deals([deal("1"), deal("2", { side: "sell", entry: "inout" })], 0),
    ).toThrow();
  });
  it("accepts a reversal and applies explicit broker offset", () => {
    const rows = mapMt5Deals(
      [deal("1"), deal("2", { side: "sell", entry: "inout", volume: 2, profit: 10 })],
      120,
    );
    expect(rows[1]?.importMetadata?.reportedGrossPnl).toBe(10);
    expect(rows[0]?.executedAt).toBe(new Date(1700000000000 - 7200000).toISOString());
  });
});
