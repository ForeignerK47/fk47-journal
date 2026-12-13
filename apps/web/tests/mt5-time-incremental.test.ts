import { describe, it, expect } from "vitest";
import { mt5Utc } from "../src/server/mt5-time";
import { mapMt5Deals } from "../src/server/mt5-deals";
describe("MT5 historical time", () => {
  it("uses winter and summer offsets", () => {
    for (const [date, hours] of [
      ["2025-01-15T12:00:00Z", 2],
      ["2025-07-15T12:00:00Z", 3],
    ] as const) {
      const t = Date.parse(date);
      expect(mt5Utc(t, 0, "Europe/Athens")).toBe(t - hours * 3600000);
    }
  });
  it("rejects ambiguous and nonexistent local times", () => {
    expect(() => mt5Utc(Date.parse("2025-10-26T03:30:00Z"), 0, "Europe/Athens")).toThrow();
    expect(() => mt5Utc(Date.parse("2025-03-30T03:30:00Z"), 0, "Europe/Athens")).toThrow();
  });
});
describe("MT5 incremental mapping", () => {
  const d = {
    ticket: "2",
    position: "10",
    symbol: "EURUSD",
    side: "sell",
    entry: "out",
    time: 1700000000000,
    volume: 0.5,
    price: 1.1,
    fee: 1,
    profit: 20,
  };
  it("accepts partial exits against stored opening volume", () => {
    expect(
      mapMt5Deals([d], 0, [{ group: "mt5-ea:10", symbol: "EURUSD", quantity: 1 }])[0]
        ?.importMetadata?.reportedGrossPnl,
    ).toBe(20);
  });
  it("rejects missing or insufficient opening volume", () => {
    expect(() => mapMt5Deals([d], 0)).toThrow();
    expect(() =>
      mapMt5Deals([d], 0, [{ group: "mt5-ea:10", symbol: "EURUSD", quantity: 0.1 }]),
    ).toThrow();
  });
});
