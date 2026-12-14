import { expect, it } from "vitest";
import { liveMilestones } from "../src/lib/account-rules";
import { defaults } from "../src/lib/risk";
import { dailyHeader, sessionStart } from "../src/server/daily-target";
import { readFileSync } from "node:fs";

it("applies paid costs once and uses open profit for both remaining amounts", () => {
  expect(liveMilestones(-20, 119.99, 100, 50)).toMatchObject({ net: 99.99, toLoss: 149.99 });
  expect(liveMilestones(-20, 120, 100, 50)).toEqual({ net: 100, toProfit: 0, toLoss: 150 });
  expect(liveMilestones(-20, -25, 100, 50)).toEqual({ net: -45, toProfit: 145, toLoss: 5 });
  expect(liveMilestones(10, undefined, 100, 50).toProfit).toBeNull();
});
it("converts the journal reset to broker time, including a short DST day", () => {
  const now = Date.parse("2026-03-08T14:00:00Z");
  const c = { ...defaults, target: 100, zone: "America/New_York" };
  const b = { accountId: "a", login: "1", server: "Demo", offset: 120, hash: "" };
  const start = sessionStart(c.zone, c.reset, now);
  expect(new Date(start).toISOString()).toBe("2026-03-08T05:00:00.000Z");
  expect(dailyHeader(c, b, now)).toBe(
    [start / 1000 + 7200, start / 1000 + 25 * 3600, 100, start / 1000].join("|"),
  );
  expect(dailyHeader({ ...c, target: 0 }, b, now)).toBe("0");
});
it("keeps execution in a separate disabled-by-default account-bound closer", () => {
  const source = readFileSync("bridges/mt5/JournalLabTargetClose.mq5", "utf8");
  for (const part of [
    "EnableAccountWideClose=false",
    "ExpectedLogin==AccountInfoInteger",
    "ExpectedServer==AccountInfoString",
    "goal!=ConfirmedProfitTarget",
    "HistorySelect",
    "DEAL_COMMISSION",
    "DEAL_SWAP",
    "DEAL_FEE",
    "ACCOUNT_PROFIT",
    "trade.PositionClose(ticket",
    "TRADE_RETCODE_DONE",
    "PositionsTotal()==0",
    "TimeLocal()-seen>5",
  ])
    expect(source).toContain(part);
  expect(source).not.toMatch(
    /OrderSend|trade\.(Buy|Sell|PositionOpen|OrderOpen|PositionModify)|WebRequest/,
  );
});
