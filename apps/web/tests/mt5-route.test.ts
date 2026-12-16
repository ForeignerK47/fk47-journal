import { afterAll, it, expect, vi } from "vitest";
import { mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { handler } from "../src/server/api";
import { foreignExecution } from "../src/db/bootstrap";

const dir = mkdtempSync(join(tmpdir(), "journal-route-"));
vi.stubEnv("JOURNAL_DATA_DIR", dir);
vi.stubEnv("JOURNAL_AUTO_BACKUP", "0");
const { db, accounts, executions, trades } = await import("../src/db");
const { POST: create } = await import("../src/app/api/mt5-connections/route");
const { POST: sync } = await import("../src/app/api/mt5-sync/route");
const origin = "http://localhost:3000";
const identity = { login: "123", server: "demo", currency: "USD" };
const connect = (zone: string) =>
  create(
    new Request(origin, {
      method: "POST",
      headers: { origin, "content-type": "application/json" },
      body: JSON.stringify({ ...identity, action: "create", name: "demo", offset: 0, zone }),
    }),
  );
afterAll(() => {
  db.$client.close();
  vi.unstubAllEnvs();
  rmSync(dir, { recursive: true, force: true });
});

it("redacts internal errors and rejects invalid zones before account creation", async () => {
  const res = await handler(() => {
    throw new Error("sensitive path");
  })();
  expect(res.status).toBe(500);
  expect(await res.json()).toEqual({ error: "Internal server error" });
  const bad = await connect("Unknown/Broker");
  expect(bad.status).toBe(400);
  expect(await bad.json()).toEqual({ error: "Invalid broker timezone." });
  expect(db.select().from(accounts).all()).toHaveLength(0);
});

it("reconciles full and fractional incremental history, guards snapshots with an indexed lookup", async () => {
  const { token, accountId } = await (await connect("UTC")).json();
  const send = (deals: unknown[], mode?: string) =>
    sync(
      new Request(origin, {
        method: "POST",
        headers: { authorization: "Bearer " + token },
        body: JSON.stringify({
          ...identity,
          deals,
          mode,
          snapshot: { balance: 100, equity: 100, positions: [] },
        }),
      }),
    );
  const first = {
    ticket: "1",
    position: "1",
    symbol: "TEST",
    time: 1700000000000,
    side: "buy",
    entry: "in",
    price: 10,
    volume: 0.1,
    profit: 0,
    fee: 1,
  };
  const second = { ...first, ticket: "2", volume: 0.2 };
  const close = {
    ...first,
    ticket: "3",
    volume: 0.3,
    entry: "out",
    side: "sell",
    time: first.time + 1000,
    profit: 12,
  };
  const history = [first, second, close];
  expect((await send(history)).status).toBe(200);
  expect((await send(history)).status).toBe(200);
  expect(db.select().from(trades).get()).toMatchObject({ grossPnl: 12, fees: 3, netPnl: 9 });
  expect((await send([first])).status).toBe(400);
  expect((await send([close, close], "incremental")).status).toBe(400);
  expect((await send([{ ...close, profit: 99 }], "incremental")).status).toBe(400);
  expect((await send([{ ...close, time: Number.MAX_SAFE_INTEGER }], "incremental")).status).toBe(
    400,
  );
  expect(db.select().from(executions).all()).toHaveLength(3);
  const next = { ...first, ticket: "4", time: close.time + 1, side: "sell" };
  expect((await send([close, next], "incremental")).status).toBe(200);
  expect((await send([...history, next])).status).toBe(200);
  expect(db.select().from(executions).all()).toHaveLength(4);
  const { GET } = await import("../src/app/api/risk/route");
  const feed = async () =>
    (await (await GET(new Request(origin + "/api/risk?compact=1"))).json())[0];
  expect((await feed()).commissions.every((x: { paid: number | null }) => x.paid === null)).toBe(
    true,
  );
  const enriched = [...history, next].map((d) => ({ ...d, commissionPaid: 0.6 }));
  expect((await send(enriched)).status).toBe(200);
  expect((await send(enriched)).status).toBe(200);
  expect((await send([{ ...next, commissionPaid: 9 }], "incremental")).status).toBe(400);
  expect((await send([{ ...next, commissionPaid: -1 }], "incremental")).status).toBe(400);
  const report = await feed();
  expect(report.commissions).toHaveLength(4);
  expect(
    report.commissions.every(
      (x: { paid: number; positionId: string }) => x.paid === 0.6 && x.positionId === "1",
    ),
  ).toBe(true);
  expect(report.trades.find((t: { closedAt: string }) => t.closedAt).netPnl).toBe(9);
  const plan = db.$client
    .prepare(
      `EXPLAIN QUERY PLAN SELECT 1 FROM executions WHERE account_id=? AND (${foreignExecution}) LIMIT 1`,
    )
    .all(accountId);
  expect(JSON.stringify(plan)).toContain("executions_non_mt5");
  const storage = await import("../src/server/executions");
  const reads = vi.spyOn(storage, "listExecutions");
  expect((await send([], "snapshot")).status).toBe(200);
  expect(reads).not.toHaveBeenCalled();
  db.update(executions).set({ source: "manual" }).run();
  expect((await send([], "snapshot")).status).toBe(400);
});

it("keeps a partial close open, applies fees once and preserves totals on full replay", async () => {
  const { saveMt5Binding } = await import("../src/server/mt5-connections");
  const accountId = "partial";
  db.insert(accounts)
    .values({
      id: accountId,
      name: "Partial",
      kind: "import",
      currency: "USD",
      createdAt: new Date().toISOString(),
    })
    .run();
  const token = saveMt5Binding({ accountId, login: "234", server: "demo", offset: 0 });
  const send = async (deals: unknown[], mode?: string) => {
    const response = await sync(
      new Request(origin, {
        method: "POST",
        headers: { authorization: "Bearer " + token },
        body: JSON.stringify({ ...identity, login: "234", deals, mode }),
      }),
    );
    expect(response.status).toBe(200);
    return response.json();
  };
  const rows = () =>
    db
      .select()
      .from(trades)
      .all()
      .filter((t) => t.accountId === accountId);
  const open = {
    ticket: "20",
    position: "5",
    symbol: "TEST",
    side: "sell",
    entry: "in",
    volume: 1,
    time: 1700000000000,
    price: 100,
    profit: 0,
    fee: 1,
  };
  const partial = {
    ...open,
    ticket: "21",
    side: "buy",
    entry: "out",
    volume: 0.4,
    time: open.time + 1000,
    price: 90,
    profit: 4,
    fee: 0.4,
  };
  const final = {
    ...partial,
    ticket: "22",
    volume: 0.6,
    time: partial.time + 1000,
    price: 105,
    profit: -3,
    fee: 0.6,
  };
  await send([open]);
  await send([open, partial], "incremental");
  expect(rows()).toMatchObject([
    { status: "open", openQuantity: 0.6, grossPnl: 4, fees: 1.4, netPnl: 2.6 },
  ]);
  expect(await send([partial, final], "incremental")).toMatchObject({ inserted: 1 });
  expect(rows()).toMatchObject([
    { status: "loss", openQuantity: 0, grossPnl: 1, fees: 2, netPnl: -1 },
  ]);
  const before = rows();
  expect(await send([open, partial, final])).toMatchObject({ inserted: 0 });
  expect(rows()).toEqual(before);
});

it("requires replay after downtime, publishes missed trades once and supports manual catch-up", async () => {
  const { saveMt5Binding } = await import("../src/server/mt5-connections");
  const { GET: risk } = await import("../src/app/api/risk/route");
  const { POST: manage, GET: connections } = await import("../src/app/api/mt5-connections/route");
  const { defaults } = await import("../src/lib/risk");
  const accountId = "offline";
  db.insert(accounts)
    .values({
      id: accountId,
      kind: "import",
      name: "Offline",
      initialBalance: 10000,
      createdAt: new Date().toISOString(),
    })
    .run();
  const token = saveMt5Binding({ accountId, login: "567", server: "demo", offset: 0 });
  const now = Date.parse("2026-06-12T16:00:00Z");
  vi.spyOn(Date, "now").mockReturnValue(now);
  try {
    db.$client
      .prepare("INSERT INTO risk_state(account,config) values(?,?)")
      .run(accountId, JSON.stringify({ ...defaults, daily: 400 }));
    const send = (deals: unknown[], balance: number, mode?: string) =>
      sync(
        new Request(origin, {
          method: "POST",
          headers: { authorization: "Bearer " + token },
          body: JSON.stringify({
            ...identity,
            login: "567",
            deals,
            mode,
            snapshot: { balance, equity: balance, floating: 0, positions: [] },
          }),
        }),
      );
    const read = async () =>
      (await (await risk(new Request(origin + "/api/risk?compact=1"))).json()).find(
        (a: { id: string }) => a.id === accountId,
      );
    const version = async () =>
      (await connections(new Request(origin + "/api/mt5-connections?revision=1"))).text();
    expect((await send([], 10000, "snapshot")).status).toBe(409);
    expect((await send([], 10000)).status).toBe(200);
    const initial = await version();
    expect((await send([], 10000, "snapshot")).status).toBe(200);
    expect(await version()).toBe(initial);
    expect((await send([], 9898, "snapshot")).status).toBe(409);
    db.$client
      .prepare("UPDATE accounts SET last_sync_at=? WHERE id=?")
      .run(new Date(now - 900000).toISOString(), accountId);
    expect((await send([], 10000, "snapshot")).status).toBe(409);
    expect((await send([], 9898, "incremental")).status).toBe(409);
    expect((await read()).s.balance).toBe(10000);
    const open = {
      ticket: "701",
      position: "70",
      symbol: "ABC",
      side: "buy",
      entry: "in",
      volume: 1,
      time: now - 120000,
      price: 120,
      fee: 1,
      commissionPaid: 1,
      profit: 0,
    };
    const deals = [
      open,
      {
        ...open,
        ticket: "702",
        entry: "out",
        side: "sell",
        price: 20,
        time: now - 60000,
        profit: -100,
      },
    ];
    expect(await (await send(deals, 9898)).json()).toMatchObject({ inserted: 2 });
    expect(await version()).not.toBe(initial);
    expect(await read()).toMatchObject({
      s: { balance: 9898 },
      monitor: { cashToday: -102 },
      trades: [{ netPnl: -102 }],
    });
    expect(
      (
        await manage(
          new Request(origin, {
            method: "POST",
            headers: { origin, "content-type": "application/json" },
            body: JSON.stringify({ action: "resync", accountId }),
          }),
        )
      ).status,
    ).toBe(200);
    expect((await send([], 9898, "snapshot")).status).toBe(409);
    expect((await send([open], 9898)).status).toBe(400);
    expect(await (await send(deals, 9898)).json()).toMatchObject({ inserted: 0 });
    expect((await read()).trades).toHaveLength(1);
  } finally {
    vi.mocked(Date.now).mockRestore();
  }
});

it("queues Dashboard history once per active account and clears it only on a committed full replay", async () => {
  const { GET: status } = await import("../src/app/api/mt5-connections/route");
  const { saveMt5Binding } = await import("../src/server/mt5-connections");
  db.$client.prepare("update accounts set archived_at='archived'").run();
  const request = () =>
    create(
      new Request(origin, {
        method: "POST",
        headers: { origin, "content-type": "application/json" },
        body: JSON.stringify({ action: "dashboard-history" }),
      }),
    );
  const pending = async () =>
    (await (await status(new Request(origin + "?history=1"))).json()).pending;
  expect(await (await request()).json()).toEqual({ pending: 0 });
  const accountId = "dashboard";
  db.insert(accounts)
    .values({
      id: accountId,
      name: "dashboard",
      kind: "import",
      createdAt: new Date().toISOString(),
    })
    .run();
  const token = saveMt5Binding({ accountId, login: "654", server: "demo", offset: 0 });
  const send = (mode?: string, modern = true, deals: unknown[] = []) =>
    sync(
      new Request(origin, {
        method: "POST",
        headers: {
          authorization: "Bearer " + token,
          ...(modern ? { "X-Journal-History": "pull" } : {}),
        },
        body: JSON.stringify({
          ...identity,
          login: "654",
          mode,
          deals,
          snapshot: { balance: 100, equity: 100, positions: [] },
        }),
      }),
    );
  expect((await send()).status).toBe(200);
  await request();
  await request();
  expect(await pending()).toBe(1);
  expect((await send("snapshot", false)).status).toBe(409);
  const heartbeat = await send("snapshot");
  expect(heartbeat.status).toBe(200);
  expect(heartbeat.headers.get("x-journal-history")).toBe("full");
  expect((await send("incremental")).headers.get("x-journal-history")).toBe("full");
  expect((await send(undefined, true, [{}])).status).toBe(400);
  expect(await pending()).toBe(1);
  expect((await send()).status).toBe(200);
  expect(await pending()).toBe(0);
  expect((await send("snapshot")).headers.has("x-journal-history")).toBe(false);
});
