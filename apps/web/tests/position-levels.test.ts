import { expect, it } from "vitest";
import { basket, distance, level } from "../src/lib/position-levels";
import type { Position } from "../src/lib/risk";
const p: Position = {
  id: "1",
  side: "buy",
  entry: 100,
  symbol: "TEST",
  price: 103,
  quantity: 1,
  profit: 30,
  tp: 105,
  sl: 95,
  perUnit: 10,
  profitUnit: 10,
  tickSize: 0.01,
  pipSize: 0.1,
};
const q = { ...p, id: "2", quantity: 3, entry: 104 };
const fees = new Map([
  ["1", 2],
  ["2", 6],
]);
it("shares weighted prices after paid commission across unequal lots", () => {
  expect(level([p, q], fees, 72, false)).toBe(105);
  expect(level([p, q], fees, -48, true)).toBe(102);
  expect(
    level(
      [p, q].map((v) => ({ ...v, side: "sell" })),
      fees,
      72,
      false,
    ),
  ).toBe(101);
  expect(
    level(
      [p, q].map((v) => ({ ...v, side: "sell" })),
      fees,
      -48,
      true,
    ),
  ).toBe(104);
});
it("rounds break even to a protective tick and preserves better stops", () => {
  expect(level([p], new Map([["1", 2.01]]), 0, true)).toBe(100.21);
  expect(level([{ ...p, side: "sell", price: 97, sl: 105 }], fees, 0, true)).toBe(99.8);
  expect(() => level([{ ...p, sl: 101 }], fees, 0, true)).toThrow();
  expect(() => level([p], new Map(), 0, true)).toThrow();
  expect(() => level([{ ...p, price: 100 }], fees, 0, true)).toThrow();
});
it("matches direction and signed distance", () => {
  expect(distance(p, 99)).toBe(" (-10)");
  expect(distance({ ...p, side: "sell" }, 97.5)).toBe(" (+25)");
  expect(basket([p, q])).toBe(true);
  expect(basket([p, { ...q, side: "sell" }])).toBe(false);
  expect(basket([p, { ...q, symbol: "OTHER" }])).toBe(false);
});
