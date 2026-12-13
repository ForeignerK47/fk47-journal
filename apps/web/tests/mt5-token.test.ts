import { describe, expect, it } from "vitest";
import { bearerHash, mt5TokenHash, newMt5Token } from "../src/server/mt5-token";
describe("MT5 connection tokens", () => {
  it("generates distinct 256-bit tokens and hashes them", () => {
    const a = newMt5Token(),
      b = newMt5Token();
    expect(a).toMatch(/^[a-f0-9]{64}$/);
    expect(a).not.toBe(b);
    expect(bearerHash("Bearer " + a)).toBe(mt5TokenHash(a));
    expect(mt5TokenHash(a)).not.toBe(a);
  });
  it("rejects malformed authorization", () => {
    for (const h of [
      null,
      "",
      "Bearer short",
      "Basic " + newMt5Token(),
      "Bearer " + newMt5Token() + "\n",
      "Bearer " + newMt5Token() + " ",
      "Bearer " + mt5TokenHash(newMt5Token()) + " extra",
    ])
      expect(bearerHash(h)).toBeNull();
  });
});
