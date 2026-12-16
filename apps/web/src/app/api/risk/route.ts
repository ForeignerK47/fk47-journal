import { objectiveInput } from "@/server/ftm";
import { controls, submit } from "@/server/controls";
import { db } from "@/db";
import { handler, ok, requireValue } from "@/server/api";
import { mt5Bindings } from "@/server/mt5-connections";
import { defaults, type Feed, type Reading, type Deal } from "@/lib/risk";
export const dynamic = "force-dynamic";
export const GET = handler((req: Request) => {
  const compact = new URL(req.url).searchParams.has("compact");
  const live = new URL(req.url).searchParams.has("live");
  const bindings = mt5Bindings();
  const extra = (
    db.$client
      .prepare(
        "select distinct journal_account_id as id from prop_accounts where profile is not null and archived=0 and status='active' and journal_account_id is not null",
      )
      .all() as { id: string }[]
  ).filter((x) => !bindings.some((b) => b.accountId === x.id));
  const stamp =
    bindings
      .map(({ accountId }) => {
        const last = db.$client
          .prepare("select at from risk_log where account=? order by minute desc limit 1")
          .get(accountId) as { at: number } | undefined;
        return last?.at ?? 0;
      })
      .join("-") + (extra.length ? "-offline-" + Math.floor(Date.now() / 5000) : "");
  if (live && stamp && req.headers.get("x-risk-reading") === stamp)
    return new Response(null, { status: 204, headers: { "Cache-Control": "private, no-store" } });
  return ok(
    db.$client.transaction(() =>
      [
        ...bindings,
        ...extra.map((x) => ({
          accountId: x.id,
          offset: 0,
          login: "",
          hash: "",
          server: "",
          zone: undefined,
        })),
      ].flatMap((binding) => {
        const { accountId: id, offset, zone } = binding;
        const sql = db.$client;
        const a = sql
          .prepare(
            "select name,currency,initial_balance,snapshot_json from accounts where id=? and archived_at is null",
          )
          .get(id) as
          | {
              name: string;
              currency: string;
              initial_balance: number;
              snapshot_json: string | null;
            }
          | undefined;
        if (!a) return [];
        const state = sql.prepare("select * from risk_state where account=?").get(id) as
          | {
              config: string;
              positions: string;
              events: string;
              monitor: string | null;
              revision: number;
              full_sync: number;
            }
          | undefined;
        const samples = sql
          .prepare("select * from risk_log where account=? order by minute desc limit ?")
          .all(id, compact ? 1 : live ? 2 : 46080)
          .reverse() as Reading[];
        const trades =
          live && binding.hash
            ? []
            : (sql
                .prepare(
                  "select t.key,t.symbol,t.opened_at as openedAt,t.closed_at as closedAt,t.quantity,t.net_pnl as netPnl,case when json_valid(e.import_metadata_json) then substr(json_extract(e.import_metadata_json,'$.group'),8) end as positionId from trades t left join executions e on e.id=json_extract(t.execution_ids_json,'$[0]') and e.account_id=t.account_id where t.account_id=? order by t.opened_at",
                )
                .all(id) as Deal[]);
        return [
          {
            ...(binding.hash ? { controls: controls(binding) } : { offline: true }),
            firm: objectiveInput(id),
            commissions:
              live && binding.hash
                ? []
                : (sql
                    .prepare(
                      `select executed_at as at,substr(json_extract(import_metadata_json,'$.group'),8) as positionId,
              json_extract(import_metadata_json,'$.commissionPaid') as paid,coalesce(json_extract(import_metadata_json,'$.reportedGrossPnl'),0)-fee as cash from executions
              where account_id=? and source='sync' and json_valid(import_metadata_json) and json_extract(import_metadata_json,'$.group') like 'mt5-ea:%' order by executed_at, json_extract(import_metadata_json,'$.order')`,
                    )
                    .all(id) as Feed["commissions"]),
            monitor: JSON.parse(state?.monitor || "null"),
            revision: state?.revision ?? 0,
            id,
            offset,
            brokerZone: zone,
            name: a.name,
            currency: a.currency,
            initial: a.initial_balance,
            s: JSON.parse(a.snapshot_json || "null"),
            config: { ...defaults, zone: zone || "UTC", ...JSON.parse(state?.config || "{}") },
            events: compact ? [] : JSON.parse(state?.events || "[]"),
            first: compact ? {} : JSON.parse(state?.positions || "{}"),
            full: state?.full_sync ?? null,
            samples,
            trades,
          } satisfies Feed,
        ];
      }),
    )(),
    { headers: { "x-risk-reading": stamp } },
  );
});
export const POST = handler(async (req: Request) => {
  requireValue(
    (req.headers.get("origin") === new URL(req.url).origin ||
      (req.headers.get("origin") === "http://127.0.0.1:3000" &&
        req.headers.get("host") === "127.0.0.1:3000" &&
        req.headers.get("sec-fetch-site") === "same-origin")) &&
      req.headers.get("content-type")?.startsWith("application/json"),
    "Same-origin JSON required.",
  );
  const body = await req.json().catch(() => null);
  const binding = mt5Bindings().find((b) => b.accountId === body?.id);
  requireValue(binding, "Invalid account.");
  if (body.scope === "trade") {
    requireValue(
      req.headers.get("sec-fetch-site") === "same-origin" &&
        req.headers.get("x-journal-action") === "trade",
      "Use the journal directly.",
    );
    submit(binding, body);
    return ok({ saved: true });
  }
  if (body.scope === "daily") {
    requireValue(
      [body.target, body.milestoneLoss].every((n) => Number.isFinite(n) && n >= 0),
      "Enter non-negative daily targets.",
    );
    const config = {
      ...defaults,
      zone: binding.zone || "UTC",
      target: body.target,
      milestoneLoss: body.milestoneLoss,
    };
    db.$client
      .transaction(() => {
        db.$client
          .prepare(
            `insert into risk_state(account,config) values(?,?)
      on conflict(account) do update set config=json_set(coalesce(config,excluded.config),'$.target',?,'$.milestoneLoss',?)`,
          )
          .run(body.id, JSON.stringify(config), body.target, body.milestoneLoss);
        if (body.auto !== undefined) {
          requireValue(
            typeof body.auto === "boolean" &&
              req.headers.get("sec-fetch-site") === "same-origin" &&
              req.headers.get("x-journal-action") === "trade",
            "Confirm from the dashboard.",
          );
          submit(binding, { ...body, kind: "auto" });
        }
      })
      .immediate();
    return ok({ saved: true });
  }
  requireValue(body.config, "Invalid rules.");
  const c = body.config as typeof defaults;
  requireValue(
    Object.keys(c).length === Object.keys(defaults).length &&
      Object.entries(defaults).every(([k, v]) => {
        const x = c[k as keyof typeof defaults];
        return (
          typeof x === typeof v &&
          (typeof x === "number"
            ? Number.isFinite(x) && x >= 0
            : typeof x !== "string" || x.length < 2000)
        );
      }),
    "Invalid rules.",
  );
  requireValue(
    c.best <= 100 && Number.isSafeInteger(c.days) && (!c.dayGainPercent || c.days > 0),
    "Check consistency and minimum trading days.",
  );
  if (body.initial !== undefined)
    requireValue(
      Number.isFinite(body.initial) && body.initial > 0,
      "Enter a positive starting balance.",
    );
  try {
    new Intl.DateTimeFormat("en", { timeZone: c.zone });
  } catch {
    requireValue(false, "Invalid time zone.");
  }
  requireValue(
    c.zone &&
      c.warn > 0 &&
      c.warn <= 100 &&
      c.stale >= 5 &&
      c.stale <= 300 &&
      ["Balance", "Equity", "Higher"].includes(c.basis) &&
      ["Static", "Equity", "End of day"].includes(c.dailyTrail) &&
      ["Static", "Equity", "End of day", "Locked"].includes(c.trail) &&
      [c.from, c.until, c.reset].every((t) => /^([01]\d|2[0-3]):[0-5]\d$/.test(t)) &&
      [c.date, c.expires].every((t) => !t || /^\d{4}-\d\d-\d\d$/.test(t)) &&
      c.blackout
        .split("\n")
        .every(
          (line) =>
            !line ||
            (/^\d{4}-\d\d-\d\d ([01]\d|2[0-3]):[0-5]\d\/\d{4}-\d\d-\d\d ([01]\d|2[0-3]):[0-5]\d$/.test(
              line,
            ) &&
              line.split("/")[0]! < line.split("/")[1]!),
        ) &&
      /^[A-Z]{3}$/.test(c.reporting),
    "Check event windows, limits, reporting currency, reset and session times.",
  );
  db.$client.transaction(() => {
    if (body.scope === "rules") {
      const saved = db.$client
        .prepare("select config from risk_state where account=?")
        .get(body.id) as { config: string | null } | undefined;
      const current = JSON.parse(saved?.config || "{}");
      c.target = current.target ?? 0;
      c.milestoneLoss = current.milestoneLoss ?? 0;
    }
    if (c.trail === "Locked") {
      const initial =
        body.initial ??
        (
          db.$client.prepare("select initial_balance from accounts where id=?").get(body.id) as {
            initial_balance: number;
          }
        ).initial_balance;
      requireValue(
        initial > 0 &&
          c.total > 0 &&
          c.lockTrigger > 0 &&
          c.lockFloor > 0 &&
          c.lockFloor >= initial - c.total &&
          c.lockFloor <= initial + c.lockTrigger,
        "Set a positive max loss and profit trigger. The locked floor must be between the original floor and trigger balance.",
      );
    }
    if (body.initial !== undefined) {
      requireValue(
        db.$client
          .prepare("update accounts set initial_balance=? where id=? and archived_at is null")
          .run(body.initial, body.id).changes === 1,
        "Account unavailable.",
      );
    }
    db.$client
      .prepare(
        "insert into risk_state(account,config) values(?,?) on conflict(account) do update set monitor=case when json_extract(config,'$.zone')=json_extract(excluded.config,'$.zone') and json_extract(config,'$.reset')=json_extract(excluded.config,'$.reset') and json_extract(config,'$.basis')=json_extract(excluded.config,'$.basis') then monitor else json_set(monitor,'$.day','','$.base',null) end,config=excluded.config",
      )
      .run(body.id, JSON.stringify(c));
  })();
  return ok({ saved: true });
});
