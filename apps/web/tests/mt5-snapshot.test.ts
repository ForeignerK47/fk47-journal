import { describe, expect, it } from "vitest";
import { validateMt5Snapshot } from "../src/server/mt5-snapshot";
const p = {
  id: "1",
  symbol: "EURUSD",
  side: "buy",
  quantity: 1,
  entry: 1.1,
  sl: 1.09,
  tp: 1.2,
  profit: 25,
};
describe("MT5 snapshots", () => {
  it("preserves account metrics and protective levels", () => {
    expect(validateMt5Snapshot({ balance: 10000, equity: 10025, positions: [p] })).toEqual({
      balance: 10000,
      equity: 10025,
      positions: [p],
    });
  });
  it("rejects duplicate positions and invalid numbers", () => {
    expect(() =>
      validateMt5Snapshot({ balance: 10000, equity: 10025, positions: [p, p] }),
    ).toThrow();
    expect(() =>
      validateMt5Snapshot({ balance: 10000, equity: Infinity, positions: [] }),
    ).toThrow();
  });
});
