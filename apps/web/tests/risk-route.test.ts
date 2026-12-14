import { afterAll, it, expect, vi } from "vitest";
import { mkdtempSync, rmSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { defaults } from "../src/lib/risk";
const dir = mkdtempSync(join(tmpdir(), "risk-"));
vi.stubEnv("JOURNAL_DATA_DIR", dir);
vi.stubEnv("JOURNAL_AUTO_BACKUP", "0");
const { db, accounts } = await import("../src/db");
const { saveMt5Binding } = await import("../src/server/mt5-connections");
const { POST: sync } = await import("../src/app/api/mt5-sync/route");
const { GET, POST } = await import("../src/app/api/risk/route");
const origin = "http://127.0.0.1:3000",
  url = origin + "/api/risk";
afterAll(() => {
  db.$client.close();
  vi.unstubAllEnvs();
  rmSync(dir, { recursive: true, force: true });
});
it("stores scoped readings and changes, enforces request origin, filters account secrets", async () => {
  const accountId = "abc",
    identity = { login: "123", server: "Test" };
  db.insert(accounts)
    .values({ id: accountId, kind: "import", name: "Demo", createdAt: new Date().toISOString() })
    .run();
  const token = saveMt5Binding({ accountId, ...identity, offset: 0 });
  const write = (origin: string, config: typeof defaults, initial?: number) =>
    POST(
      new Request(url, {
        method: "POST",
        headers: { origin, "content-type": "application/json" },
        body: JSON.stringify({ id: accountId, config, initial }),
      }),
    );
  expect((await write("https://example.org", defaults)).status).toBe(400);
  expect((await write(origin, { ...defaults, stale: -5 })).status).toBe(400);
  expect((await write(origin, { ...defaults, daily: 300 })).status).toBe(200);
  for (const sl of [99, 98, 100]) {
    const res = await sync(
      new Request(origin + "/api/mt5-sync", {
        method: "POST",
        headers: { authorization: "Bearer " + token },
        body: JSON.stringify({
          ...identity,
          currency: "USD",
          mode: sl === 99 ? undefined : "snapshot",
          deals: [],
          snapshot: {
            balance: 10000,
            equity: 10000 + sl,
            execution: 1,
            dual: 1,
            positions: [
              {
                id: "1",
                symbol: "TEST",
                quantity: 1,
                step: 0.01,
                minLot: 0.01,
                entry: 100,
                sl,
                tp: 105,
                profit: 20,
                side: "buy",
                price: 102,
                quoteAge: 0,
                slCash: (sl - 100) * 10,
              },
            ],
          },
        }),
      }),
    );
    expect(res.status).toBe(200);
  }
  const body = await (await GET(new Request(url))).json();
  expect(body).toHaveLength(1);
  expect(body[0].events.map((x: { action: string }) => x.action)).toEqual([
    "First seen",
    "Widened",
    "Tightened",
  ]);
  expect(body[0].first["1"].risk).toBe(10);
  expect(body[0].config.daily).toBe(300);
  expect(body[0].samples.at(-1).equity).toBe(10100);
  expect(JSON.stringify(body)).not.toContain(token);
  const post = (data: object) =>
    POST(
      new Request(url, {
        method: "POST",
        headers: {
          origin,
          "content-type": "application/json",
          "sec-fetch-site": "same-origin",
          "x-journal-action": "trade",
        },
        body: JSON.stringify({ scope: "trade", id: accountId, ...data }),
      }),
    );
  const positions = body[0].s.positions;
  const { dispatch, encode } = await import("../src/server/controls");
  const { mt5Bindings } = await import("../src/server/mt5-connections");
  const b = mt5Bindings()[0]!;
  expect((await post({ positions, kind: "percent", amount: 33.33 })).status).toBe(400);
  expect((await post({ positions, kind: "percent", amount: 25 })).status).toBe(200);
  expect((await post({ positions, kind: "close" })).status).toBe(400);
  const cmd = dispatch(b, body[0].s);
  expect(cmd.auto).toBe(false);
  expect(cmd.command).toContain(",percent,0.25,-1,-1");
  expect(dispatch(b, body[0].s).command).toBe("0");
  dispatch(b, { ...body[0].s, ack: Number(cmd.command.split("|")[0]), failed: 0 });
  const pair = [...positions, { ...positions[0], id: "2" }];
  expect(encode({ positions: pair, kind: "levels", tp: 110 }, pair)).toContain(",levels,0,-1,110;");
  expect(encode({ positions: pair, kind: "close" }, pair).split(";")).toHaveLength(2);
  expect(encode({ positions, kind: "lots", amount: 0.5 }, positions)).toContain(",lots,0.5");
  expect(() => encode({ positions, kind: "close" }, [])).toThrow();
  const mixed = [...positions, { ...positions[0], id: "2", symbol: "OTHER" }];
  expect(() => encode({ positions: mixed, kind: "levels", sl: 1 }, mixed)).toThrow();
  expect((await post({ kind: "auto", auto: true, target: 99 })).status).toBe(400);
  await write(origin, { ...defaults, target: 100 });
  expect((await post({ kind: "auto", auto: true, target: 100, milestoneLoss: 0 })).status).toBe(
    200,
  );
  expect(dispatch(b, body[0].s).auto).toBe(true);
  expect(dispatch(b, { ...body[0].s, dual: undefined }).auto).toBe(false);
  expect((await post({ scope: "daily", auto: true, target: 0, milestoneLoss: 50 })).status).toBe(
    200,
  );
  expect((await post({ scope: "daily", auto: true, target: 0, milestoneLoss: 0 })).status).toBe(
    400,
  );
  await post({ kind: "auto", auto: false });
  expect(dispatch(b, body[0].s).auto).toBe(false);
  const today = new Date().toISOString().slice(0, 10);
  expect(
    (
      await write(origin, {
        ...defaults,
        verified: true,
        daily: 100,
        reference: 11000,
        date: today,
      })
    ).status,
  ).toBe(200);
  const { recordRisk } = await import("../src/server/risk-log");
  recordRisk(accountId, body[0].s, false);
  recordRisk(accountId, body[0].s, false);
  const latest = await (await GET(new Request(url + "?live=1"))).json();
  expect(latest[0].monitor.breaches).toHaveLength(1);
  expect(latest[0].monitor.breaches[0].floor).toBe(10900);
  expect(latest[0].trades).toEqual([]);
  const fresh = await GET(new Request(url));
  const stamp = fresh.headers.get("x-risk-reading")!;
  expect(
    (await GET(new Request(url + "?live=1", { headers: { "x-risk-reading": stamp } }))).status,
  ).toBe(204);
  const updated = { ...defaults, days: 5, dayGainPercent: 0.5, best: 40, percentView: true };
  expect((await write(origin, { ...updated, days: 1.5 }, 100)).status).toBe(400);
  expect((await write(origin, { ...updated, best: 101 }, 100)).status).toBe(400);
  expect((await write(origin, updated, -1)).status).toBe(400);
  expect((await write(origin, updated, 25000)).status).toBe(200);
  const [compact] = await (await GET(new Request(url + "?compact=1"))).json();
  expect(compact.initial).toBe(25000);
  expect(compact.config).toEqual(updated);
  expect(compact.samples).toHaveLength(1);
  expect(compact.events).toEqual([]);
  const lock = {
    ...updated,
    total: 2000,
    trail: "Locked",
    lockFloor: 25000,
    lockTrigger: 1000,
    verified: true,
    dailyTrail: "Equity",
  };
  expect((await write(origin, { ...lock, lockFloor: 27000 }, 25000)).status).toBe(400);
  expect((await write(origin, { ...lock, dailyTrail: "Locked" }, 25000)).status).toBe(400);
  expect((await write(origin, lock, 25000)).status).toBe(200);
  for (const balance of [26000, 24950])
    recordRisk(accountId, { ...body[0].s, balance, equity: balance }, false);
  const [after] = await (await GET(new Request(url))).json();
  expect(after.monitor.highBalance).toBe(26000);
  expect(after.monitor.breaches.at(-1)).toMatchObject({ kind: "Overall", floor: 25000 });
  const scoped = (data: object) =>
    POST(
      new Request(url, {
        method: "POST",
        headers: { origin, "content-type": "application/json" },
        body: JSON.stringify({ id: accountId, ...data }),
      }),
    );
  expect((await scoped({ scope: "daily", target: -1, milestoneLoss: 100 })).status).toBe(400);
  expect(
    (await scoped({ scope: "daily", target: 300, milestoneLoss: 100, initial: 1 })).status,
  ).toBe(200);
  const read = async () => (await (await GET(new Request(url))).json())[0];
  expect(await read()).toMatchObject({
    initial: 25000,
    config: { ...lock, target: 300, milestoneLoss: 100 },
  });
  expect((await scoped({ scope: "rules", config: { ...lock, best: 33 } })).status).toBe(200);
  expect((await read()).config).toMatchObject({ target: 300, milestoneLoss: 100, best: 33 });
  const at = Date.parse("2030-01-01T12:00:00Z");
  recordRisk(accountId, { ...body[0].s, floating: 300 }, false, at);
  recordRisk(accountId, { ...body[0].s, floating: 0, positions: [] }, false, at + 1000, true);
  expect((await read()).monitor.reached).toBe(300);
  recordRisk(accountId, { ...body[0].s, floating: 0 }, false, at + 86400000, true);
  expect((await read()).monitor.reached).toBe(0);
  db.delete(accounts).run();
  expect(db.$client.prepare("select * from risk_log").all()).toHaveLength(0);
});
it("EA exports the extended snapshot and only targets existing positions", () => {
  const source = readFileSync("bridges/mt5/JournalLabSync.mq5", "utf8");
  expect(source).toContain("req.position=ticket");
  expect(source).not.toMatch(/trade\.(Buy|Sell|PositionOpen)\(/);
  for (const field of [
    "price",
    "quoteAge",
    "slCash",
    "tpCash",
    "margin",
    "floating",
    "perUnit",
    "serverTime",
  ])
    expect(source).toContain('\\"' + field + '\\":');
  expect(source).toContain("OrderCalcProfit");
  expect(source).toContain("OrderCalcMargin");
});
