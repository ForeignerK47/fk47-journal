"use client";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { useActions } from "@/components/action-dialog";
import { useEffect, useMemo, useState } from "react";
import { basket, distance, level as cashLevel } from "@/lib/position-levels";
import { usePrivacy } from "@/components/privacy";
import { position, clock, type Feed, type Position } from "@/lib/risk";
import { convertRule, tradingStats, qualifyingDays } from "@/lib/account-rules";
import { objectives, plans } from "@/lib/ftm";
import { Cards } from "./cards";
import { CardTitle } from "@/components/ui/card";
import {
  CircleCheck,
  Settings,
  Wallet,
  Scale,
  Activity,
  CircleDollarSign,
  ChartNoAxesCombined,
  CalendarDays,
  SlidersHorizontal,
  Layers3,
} from "lucide-react";
import {
  recoveredReset,
  liveMilestones,
  commissionTotals,
  floors,
  consistencyGap,
} from "@/lib/account-rules";
import "./risk.css";
const models: Record<string, string> = {
  Static: "Static",
  Equity: "Intraday trailing",
  "End of day": "EOD trailing",
  Locked: "Lock after profit target",
};

const columns = [
  "Symbol",
  "Lots",
  "Entry price",
  "Current price",
  "TP",
  "SL",
  "Gain at TP",
  "Loss at SL",
  "Commissions paid",
  "P&L",
];
const pct = (x: number) => x.toLocaleString("en-US", { maximumFractionDigits: 2 }) + "%";
const color = (x: number) => (x > 0 ? "positive" : x < 0 ? "negative" : "");
const limits = {
  profit: "Profit target",
  daily: "Daily loss limit",
  total: "Max loss limit",
};
type Key = keyof typeof limits;
const keys = Object.keys(limits) as Key[];

function DailyTargets({ a, close }: { a: Feed; close: (saved: boolean) => void }) {
  const actions = useActions();
  const [auto, setAuto] = useState(!!a.controls?.auto);
  const [percent, setPercent] = useState(a.config.percentView && a.initial > 0);
  const [values, setValues] = useState(() =>
    [a.config.target, a.config.milestoneLoss].map((n) =>
      String(percent ? convertRule(n, a.initial, true) : n),
    ),
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function save() {
    setBusy(true);
    setError("");
    const [target, milestoneLoss] = values.map((v) =>
      percent ? convertRule(Number(v), a.initial, false) : Number(v),
    );
    if (
      auto &&
      !(await actions.confirm(
        a.name +
          " · Close ALL open positions at either enabled daily limit? This may trigger immediately.\n\nProfit target · " +
          (target || "Off") +
          "\nLoss limit · " +
          (milestoneLoss || "Off") +
          "\nCurrency · " +
          a.currency,
        "Confirm auto-close",
        "Save and enable",
      ))
    ) {
      setBusy(false);
      return;
    }
    try {
      const res = await fetch("/api/risk", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-journal-action": "trade" },
        body: JSON.stringify({ id: a.id, scope: "daily", auto, target, milestoneLoss }),
      });
      if (!res.ok) throw Error((await res.json()).error || "Check the daily targets.");
      close(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to save daily targets.");
      setBusy(false);
    }
  }
  return (
    <form
      id="daily-targets"
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
    >
      <fieldset disabled={busy}>
        <div className="inputs">
          {["Daily profit target", "Daily loss limit"].map((label, i) => (
            <label key={label}>
              {label} ({percent ? "%" : a.currency})
              <input
                required
                type="number"
                min="0"
                step="any"
                value={values[i]}
                onChange={(e) => setValues(values.map((v, j) => (i === j ? e.target.value : v)))}
              />
            </label>
          ))}
          <label>
            Units
            <select
              value={percent ? "percent" : "cash"}
              onChange={(e) => {
                const next = e.target.value === "percent";
                setValues(
                  values.map((v) =>
                    v === "" ? "" : String(convertRule(Number(v), a.initial, next)),
                  ),
                );
                setPercent(next);
              }}
            >
              <option value="cash">
                {a.currency === "USD" ? "$ Amount" : a.currency + " amount"}
              </option>
              <option disabled={!(a.initial > 0)} value="percent">
                % of starting balance
              </option>
            </select>
          </label>
        </div>
        <label className="auto-option">
          <input type="checkbox" checked={auto} onChange={(e) => setAuto(e.target.checked)} />
          Close all positions at the daily profit target or loss limit
        </label>
        <div className="bar">
          <small role="status">
            {error ||
              "Targets include open P&L and paid deal costs. Enter 0 to turn either off. Use JournalLabSync 1.202 with Algo Trading enabled."}
          </small>
          <button type="button" onClick={() => close(false)}>
            Cancel
          </button>
          <button className="primary">{busy ? "Saving…" : "Save targets"}</button>
        </div>
      </fieldset>
    </form>
  );
}

function Editor({ a, close }: { a: Feed; close: (saved: boolean) => void }) {
  const c = a.config;
  const [initial, start] = useState(String(a.initial || ""));
  const [percent, unit] = useState(c.percentView && a.initial > 0);
  const [values, set] = useState(
    () =>
      Object.fromEntries(
        keys.map((k) => [k, String(percent ? convertRule(c[k], a.initial, true) : c[k])]),
      ) as Record<Key, string>,
  );
  const [dailyTrail, setDaily] = useState(c.dailyTrail);
  const [trail, setOverall] = useState(c.trail);
  const [trigger, setTrigger] = useState(String(c.lockTrigger || ""));
  const [locked, setLocked] = useState(String(c.lockFloor || ""));
  const [best, cap] = useState(String(c.best || ""));
  const [days, count] = useState(String(c.days || ""));
  const [gain, threshold] = useState(String(c.dayGainPercent || ""));
  const [consistent, enableCap] = useState(c.best > 0);
  const [minimum, enableDays] = useState(c.days > 0);
  const [byGain, mode] = useState(c.dayGainPercent > 0);
  const [saving, busy] = useState(false),
    [error, say] = useState("");
  function switchUnit(next: boolean) {
    if (!(Number(initial) > 0)) {
      say("Enter the starting balance first.");
      return;
    }
    set(
      Object.fromEntries(
        keys.map((k) => [k, String(convertRule(Number(values[k]), Number(initial), next))]),
      ) as Record<Key, string>,
    );
    unit(next);
    say("");
  }
  async function save() {
    busy(true);
    say("");
    const config = {
      ...c,
      dailyTrail,
      trail,
      lockTrigger: Number(trigger),
      lockFloor: Number(locked),
      best: consistent ? Number(best) : 0,
      days: minimum ? Number(days) : 0,
      dayGainPercent: minimum && byGain ? Number(gain) : 0,
      percentView: percent,
    };
    for (const k of keys)
      config[k] = percent
        ? convertRule(Number(values[k]), Number(initial), false)
        : Number(values[k]);
    try {
      const res = await fetch("/api/risk", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: a.id, scope: "rules", initial: Number(initial), config }),
      });
      if (!res.ok) throw Error((await res.json()).error || "Check the rules and try again.");
      close(true);
    } catch (e) {
      say(e instanceof Error ? e.message : "Unable to save.");
      busy(false);
    }
  }
  function model(label: string, value: string, change: (v: string) => void, overall = false) {
    return (
      <label>
        {label}
        <select value={value} onChange={(e) => change(e.target.value)}>
          {Object.entries(models)
            .filter(([k]) => overall || k !== "Locked")
            .map(([k, name]) => (
              <option key={k} value={k}>
                {name}
              </option>
            ))}
        </select>
      </label>
    );
  }
  function choice(label: string, on: boolean, change: (x: boolean) => void) {
    return (
      <label>
        {label}
        <select value={on ? "yes" : "no"} onChange={(e) => change(e.target.value === "yes")}>
          <option value="no">No</option>
          <option value="yes">Yes</option>
        </select>
      </label>
    );
  }
  function input(
    label: string,
    v: string,
    change: (x: string) => void,
    min = 0,
    max?: number,
    step: number | "any" = "any",
  ) {
    return (
      <label>
        {label}
        <input
          type="number"
          required
          min={min}
          step={step}
          max={max}
          value={v}
          onChange={(e) => change(e.target.value)}
        />
      </label>
    );
  }
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
    >
      <fieldset disabled={saving}>
        <div className="bar">
          <h2>
            <SlidersHorizontal />
            Account rules
          </h2>
          <select
            aria-label="Rule units"
            value={percent ? "percent" : "cash"}
            onChange={(e) => switchUnit(e.target.value === "percent")}
          >
            <option value="cash">
              {a.currency === "USD" ? "$ Amount" : a.currency + " amount"}
            </option>
            <option value="percent">% of starting balance</option>
          </select>
        </div>
        <div className="inputs">
          {input("Starting balance (" + a.currency + ")", initial, start, 0.01)}
          {keys.map((k) => (
            <div key={k}>
              {input(limits[k] + " (" + (percent ? "%" : a.currency) + ")", values[k], (v) =>
                set({ ...values, [k]: v }),
              )}
            </div>
          ))}
        </div>
        <div className="inputs">
          {model("Daily loss type", dailyTrail, setDaily)}
          {model("Overall loss type", trail, setOverall, true)}
          {trail === "Locked" && (
            <>
              {input("Profit to trigger lock (" + a.currency + ")", trigger, setTrigger, 0.01)}
              {input("Locked balance floor (" + a.currency + ")", locked, setLocked, 0.01)}
            </>
          )}
        </div>
        <div className="inputs">
          {choice("Consistency rule", consistent, enableCap)}
          {consistent && input("Best day cap (%)", best, cap, 0.000001, 100)}
        </div>
        <div className="inputs">
          {choice("Minimum trading days", minimum, enableDays)}
          {minimum && (
            <>
              {input("Days required", days, count, 1, undefined, 1)}
              <label>
                Count a day by
                <select
                  value={byGain ? "gain" : "entry"}
                  onChange={(e) => mode(e.target.value === "gain")}
                >
                  <option value="entry">Trade placement</option>
                  <option value="gain">Net gain</option>
                </select>
              </label>
              {byGain && input("Required gain (%)", gain, threshold, 0.000001)}
            </>
          )}
        </div>
        <div className="bar">
          <small>{error || "Zero turns off a target or loss limit."}</small>
          <button type="button" onClick={() => close(false)}>
            Cancel
          </button>
          <button className="primary">{saving ? "Saving…" : "Save rules"}</button>
        </div>
      </fieldset>
    </form>
  );
}
function Account({
  a,
  now,
  err,
  refresh,
}: {
  a: Feed;
  now: number;
  err: boolean;
  refresh: () => void;
}) {
  const actions = useActions();
  const { s, config: c, initial } = a;
  const [dailyOpen, openDaily] = useState(false);
  const [editing, edit] = useState(false);
  const today = clock(c.zone, c.reset).day(now);
  const stats = useMemo(
    () => tradingStats(a.trades, c.zone, c.reset, today),
    [a.trades, c.zone, c.reset, today],
  );
  const commissions = useMemo(
    () => commissionTotals(a.commissions ?? [], c.zone, c.reset, today),
    [a.commissions, c.zone, c.reset, today],
  );

  const days = qualifyingDays(stats, c.dayGainPercent, initial);
  const age = (now - (a.samples.at(-1)?.at ?? 0)) / 1000;
  const stale = err || !s || age > c.stale || age < 0;
  const result = useMemo(
    () => (a.firm ? objectives(a, a.firm, now, stale || !!a.offline) : null),
    [a, stale, Math.floor(now / 60000)],
  );
  const bestCap = result?.consistency ?? c.best;
  const gap = consistencyGap(result?.best ?? stats.best, result?.net ?? stats.total, bestCap);
  const consistency = result
    ? result.net > 0
      ? (result.best * 100) / result.net
      : null
    : stats.consistency;
  const { net, toProfit, toLoss } = liveMilestones(
    commissions.cash,
    stale ? undefined : s?.floating,
    c.target,
    c.milestoneLoss,
  );
  const hit =
    c.target > 0 &&
    (toProfit === 0 || (a.monitor?.day === today && a.monitor.reached === c.target));
  const [selected, selectRows] = useState<Position[]>([]);
  const byId = new Map(s?.positions.map((p) => [p.id, p]));
  const selection = selected.filter((row) => {
    const p = byId.get(row.id);
    return (
      p &&
      p.side === row.side &&
      p.symbol === row.symbol &&
      p.entry === row.entry &&
      p.quantity === row.quantity &&
      p.tp === row.tp &&
      p.sl === row.sl
    );
  });
  const selectedIds = new Set(selection.map((p) => p.id));
  const selectedSymbol = selection[0]?.symbol;
  const matching =
    selectedSymbol && selection.every((p) => p.symbol === selectedSymbol)
      ? (s?.positions.filter((p) => p.symbol === selectedSymbol) ?? [])
      : [];
  useEffect(() => {
    if (selection.length !== selected.length) selectRows(selection);
  }, [s, selected]);
  const allSelected = selection.length === s?.positions.length;
  const oversized = selection.length > 30;
  const [editingRows, showRows] = useState<Position[]>([]);
  const [kind, choose] = useState("close");
  const [busy, wait] = useState(false);
  const [message, notice] = useState("");
  const ready = !stale && age < 5 && s?.execution === 1 && !busy;
  function manage(rows: Position[], mode: string) {
    showRows(rows);
    choose(mode);
    notice("");
  }
  async function send(payload: Record<string, unknown>, summary: string) {
    if (
      busy ||
      !(await actions.confirm(
        a.name + " · " + a.currency + "\n\n" + summary,
        "Review trade action",
        "Confirm trade action",
      ))
    )
      return;
    wait(true);
    notice("");
    try {
      const res = await fetch("/api/risk", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-journal-action": "trade" },
        body: JSON.stringify({ id: a.id, scope: "trade", ...payload }),
      });
      if (!res.ok) throw Error((await res.json()).error);
      showRows([]);
      selectRows([]);
      refresh();
    } catch (e) {
      notice(e instanceof Error ? e.message : "Check MT5 before retrying.");
    } finally {
      wait(false);
    }
  }
  const armed =
    !stale && s?.execution === 1 && s?.armedTarget === c.target && s?.armedLoss === c.milestoneLoss;
  const status = a.controls?.auto
    ? armed
      ? "Auto-close armed"
      : "Auto-close on · awaiting MT5"
    : "Auto-close off";
  function protect(raw: Position) {
    try {
      const sl = cashLevel([raw], commissions.positions, 0, true);
      void send(
        { kind: "levels", positions: [raw], sl },
        "Move " +
          raw.symbol +
          " #" +
          raw.id +
          " SL to " +
          sl +
          " to cover paid commissions? Future fees and slippage excluded.",
      );
    } catch (e) {
      notice((e as Error).message);
    }
  }
  const money = new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: a.currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  const cash = (n?: number | null) => (n == null ? "—" : money.format(n));
  const pnl = (n?: number | null) =>
    n == null ? (
      "—"
    ) : (
      <span className={color(n)}>
        {n > 0 ? "+" : ""}
        {cash(n)}
      </span>
    );
  const amount = (x: number) => (c.percentView && initial > 0 ? pct((x * 100) / initial) : cash(x));
  const overall = s && initial > 0 ? s.balance - initial : null;
  const recovered =
    !stale &&
    c.daily &&
    c.dailyTrail !== "End of day" &&
    !(c.date === today && c.reference) &&
    (a.monitor?.day !== today || a.monitor?.base == null)
      ? recoveredReset(a, clock(c.zone, c.reset).day, today, c.basis !== "Balance")
      : null;
  const level = floors(
    recovered == null ? c : { ...c, date: today, reference: recovered },
    initial,
    a.monitor,
    today,
    s?.balance ?? 0,
  );
  const remaining = (limit: number, level: number | null) =>
    limit && level != null && s && !stale
      ? s.equity < level
        ? amount(level - s.equity) + " over limit"
        : amount(s.equity - level) + " left"
      : "";
  function row(label: string, value: string, detail = "") {
    return (
      <div>
        <dt>{label}</dt>
        <dd>{value}</dd>
        {detail && <dd className="detail">{detail}</dd>}
      </div>
    );
  }
  const panel =
    result && a.firm ? (
      <>
        <div className="bar">
          <h2>
            <SlidersHorizontal />
            {plans[a.firm.profile.plan]} ·{" "}
            {result.funded ? "Funded" : a.firm.program === "verification" ? "Phase 2" : "Phase 1"}
          </h2>
          <a className="underline" href="/accounts">
            Edit in Accounts
          </a>
        </div>
        <div className="px-6 pb-4">
          <b className={result.ready ? "positive" : ""}>
            {result.funded ? "Payout" : "Evaluation"} ·{" "}
            {result.ready
              ? result.funded
                ? "Eligible by tracked rules · verify with firm"
                : "Tracked requirements met"
              : result.rows.some((x) => x.ok === false && !x.advisory)
                ? "Not yet eligible"
                : result.unknown
                  ? "Verification needed"
                  : "Not yet eligible"}
          </b>
          <div className="mt-1 text-xs text-muted-foreground">
            {a.firm.firm} · {cash(a.firm.size)} · 5 pm New York reset
            {result.share ? " · " + result.share : ""}
          </div>
        </div>
        <dl>
          {result.rows.map((x) => (
            <div key={x.label}>
              <dt>{x.label}</dt>
              <dd>
                <span className={x.ok === null ? "" : x.ok ? "positive" : "negative"}>
                  {x.ok === null ? "Check" : x.ok ? "Met" : x.advisory ? "Warning" : "Not met"}
                </span>
              </dd>
              <dd className="detail">{x.detail}</dd>
            </div>
          ))}
        </dl>
        <div className="border-t px-6 py-4 text-xs leading-relaxed text-muted-foreground">
          Estimate from recorded trades and observed balances. The current day can change. Verify
          prior highs, gaps, trading restrictions, Shield history and KYC with the firm before
          requesting a payout.{" "}
          <a
            className="underline"
            href="https://intercom.help/fundedtradermarkets/en"
            target="_blank"
            rel="noreferrer"
          >
            Official rules
          </a>
        </div>
      </>
    ) : null;
  if (a.offline)
    return (
      <section className="rounded-xl border bg-card">
        {panel ?? "Refresh to update the account."}
      </section>
    );
  return (
    <Cards
      account={a.id}
      items={{
        summary: (
          <div className="summary">
            <div>
              <CardTitle>
                <Wallet />
                Balance
              </CardTitle>
              <strong>{cash(s?.balance)}</strong>
            </div>
            <div>
              <CardTitle>
                <Scale />
                Equity
              </CardTitle>
              <strong>{cash(s?.equity)}</strong>
            </div>
            <div>
              <CardTitle>
                <Activity />
                Open P&L
              </CardTitle>
              <strong>{pnl(s?.floating)}</strong>
            </div>
            <div>
              <CardTitle>
                <CircleDollarSign />
                Overall P&L
              </CardTitle>
              <strong>{pnl(overall)}</strong>
            </div>
            {bestCap > 0 && (
              <div>
                <CardTitle>
                  <ChartNoAxesCombined />
                  Consistency
                </CardTitle>
                <strong>{consistency == null ? "—" : pct(consistency)}</strong>
                <small title="Assumes the best day stays unchanged">
                  {gap == null
                    ? "Awaiting a profitable day"
                    : gap > 0
                      ? cash(gap) + " more needed"
                      : "Requirement met"}
                </small>
              </div>
            )}
          </div>
        ),
        today: (
          <>
            <div className="bar">
              <h2>
                <CalendarDays />
                Today{" "}
                <span
                  role="img"
                  aria-label={status}
                  title={status}
                  className={"signal" + (a.controls?.auto ? " enabled" : "")}
                />
                {a.controls?.auto && !armed && <small>Awaiting MT5</small>}
              </h2>
              <span className="text-muted-foreground">{today}</span>
              <button
                type="button"
                aria-label="Daily target settings"
                aria-expanded={dailyOpen}
                aria-controls={dailyOpen ? "daily-targets" : undefined}
                className="daily-gear"
                onClick={() => openDaily(!dailyOpen)}
              >
                <Settings size={17} />
              </button>
            </div>
            <div className="daily">
              <div>
                <CardTitle>Live net P&L</CardTitle>
                <strong>{pnl(net)}</strong>
              </div>
              <div>
                <CardTitle>Commissions paid</CardTitle>
                <strong>{cash(commissions.daily)}</strong>
              </div>
              <div>
                <CardTitle>Win rate</CardTitle>
                <strong>{stats.winRate == null ? "—" : pct(stats.winRate)}</strong>
              </div>
              <div>
                <CardTitle>Closed trades</CardTitle>
                <strong>{stats.count}</strong>
              </div>
            </div>
            {(commissions.daily === null ||
              s?.positions.some((p) => commissions.positions.get(p.id) == null)) && (
              <div className="commission-note">
                Missing commissions? Sync full history with JournalLabSync 1.202.
              </div>
            )}
            {dailyOpen ? (
              <DailyTargets
                a={a}
                close={(saved) => {
                  openDaily(false);
                  if (saved) refresh();
                }}
              />
            ) : (
              <div className="milestones">
                {hit ? (
                  <div className="target-hit" role="status">
                    <CircleCheck size={20} />
                    <div>
                      Today’s profit target reached
                      <div>
                        {stale
                          ? "Check positions in MT5"
                          : s?.positions.length
                            ? "Positions still open · Check MT5"
                            : "Come back tomorrow"}
                      </div>
                    </div>
                  </div>
                ) : null}
                {(
                  [
                    ["Profit target", c.target, toProfit],
                    ["Loss limit", c.milestoneLoss, toLoss],
                  ] as const
                ).map(([label, goal, left], index) =>
                  hit && index === 0 ? null : (
                    <div key={label}>
                      <div className="flex justify-between gap-2">
                        <span>
                          {label}
                          {goal > 0 ? " · " + cash(goal) : ""}
                        </span>
                        <span>
                          {!goal
                            ? "Off"
                            : left == null
                              ? "Waiting for MT5"
                              : left === 0
                                ? "Reached"
                                : cash(left) + " left"}
                        </span>
                      </div>
                      {goal > 0 && left != null && (
                        <progress aria-label={label} max={goal} value={Math.max(0, goal - left)} />
                      )}
                    </div>
                  ),
                )}
              </div>
            )}
          </>
        ),
        positions: (
          <>
            <div className="bar">
              <h2>
                <Layers3 />
                Open positions
              </h2>
              {!!s?.positions.length && !editingRows.length && (
                <button
                  type="button"
                  disabled={busy || stale}
                  onClick={() => selectRows(allSelected ? [] : [...s.positions])}
                >
                  {allSelected ? "Deselect all" : "Select all"}
                </button>
              )}
              {stale && (
                <small role="status">
                  {err
                    ? "Connection lost · Retrying…"
                    : s
                      ? "Last snapshot · Data stale"
                      : "Waiting for MT5"}
                </small>
              )}
            </div>
            {message && !editingRows.length && (
              <div className="trade-tools" role="alert">
                {message}
              </div>
            )}
            {a.controls?.status && (
              <div className="trade-tools" role="status">
                {a.controls.status}
              </div>
            )}
            {oversized && (
              <p className="px-5" role="status">
                Select up to 30 positions per action.
              </p>
            )}
            {selection.length > 0 && !editingRows.length && (
              <div className="trade-tools bulk-actions">
                {matching.length > selection.length && (
                  <button
                    className="symbol-select"
                    disabled={busy || stale}
                    onClick={() => selectRows(matching)}
                  >
                    Select all {selectedSymbol} ({matching.length})
                  </button>
                )}
                <button disabled={!ready || oversized} onClick={() => manage(selection, "close")}>
                  Close · {selection.length}
                </button>
                <button
                  disabled={
                    !ready || oversized || selection.some((p) => p.symbol !== selection[0]?.symbol)
                  }
                  onClick={() => manage(selection, "levels")}
                >
                  Edit TP/SL
                </button>
                {basket(selection) && (
                  <button disabled={!ready || oversized} onClick={() => manage(selection, "cash")}>
                    TP/SL · {a.currency}
                  </button>
                )}
                {!allSelected && (
                  <button className="clear-selection" onClick={() => selectRows([])}>
                    Clear
                  </button>
                )}
              </div>
            )}
            {editingRows.length > 0 && (
              <Dialog
                open
                onOpenChange={(open) => {
                  if (!open && !busy) {
                    showRows([]);
                    notice("");
                  }
                }}
              >
                <DialogContent className="max-w-md">
                  <div className="grid gap-1">
                    <DialogTitle>
                      {kind === "levels"
                        ? "Edit TP / SL"
                        : kind === "cash"
                          ? "Combined TP / SL"
                          : "Close positions"}
                    </DialogTitle>
                    <DialogDescription>
                      {a.name} · {a.currency}
                    </DialogDescription>
                  </div>
                  <form
                    className="position-editor"
                    onSubmit={(e) => {
                      e.preventDefault();
                      const fields = new FormData(e.currentTarget);
                      const read = (name: string) =>
                        fields.get(name) ? Number(fields.get(name)) : undefined;
                      const sl = read("sl"),
                        tp = read("tp"),
                        amount = read("amount");
                      if (kind === "levels" && sl === undefined && tp === undefined) {
                        notice("Enter a take profit or stop loss price.");
                        return;
                      }
                      if (
                        (kind === "percent" || kind === "lots") &&
                        (!amount ||
                          amount <= 0 ||
                          amount >= (kind === "percent" ? 100 : editingRows[0]!.quantity))
                      ) {
                        notice("Choose a positive size smaller than the full position.");
                        return;
                      }
                      if (kind === "cash") {
                        try {
                          if (!(tp || sl) || tp === 0 || sl === 0)
                            throw Error("Enter a positive amount or leave one field blank.");
                          const active = editingRows.map((row) => {
                            const live = s?.positions.find((v) => v.id === row.id);
                            if (
                              !live ||
                              live.quoteAge == null ||
                              live.quoteAge < 0 ||
                              live.quoteAge + age > 60
                            )
                              throw Error("Refresh selected quotes.");
                            return live;
                          });
                          const levels = {
                            tp: tp
                              ? cashLevel(active, commissions.positions, tp, false)
                              : undefined,
                            sl: sl
                              ? cashLevel(active, commissions.positions, -sl, true)
                              : undefined,
                          };
                          void send(
                            { kind: "levels", positions: editingRows, ...levels },
                            "Shared TP " +
                              (levels.tp ?? "unchanged") +
                              " / SL " +
                              (levels.sl ?? "unchanged") +
                              " for " +
                              editingRows.map((r) => r.symbol + " #" + r.id).join(", ") +
                              "? Estimated net after paid commissions. Rounding, conversion and execution can change the result.",
                          );
                        } catch (e) {
                          notice((e as Error).message);
                        }
                        return;
                      }
                      const action =
                        kind === "levels"
                          ? "Set TP " + (tp ?? "unchanged") + " / SL " + (sl ?? "unchanged")
                          : kind === "close"
                            ? "Close in full"
                            : "Close " + amount + (kind === "percent" ? "%" : " lots");
                      void send(
                        { kind, positions: editingRows, sl, tp, amount },
                        action +
                          "?\n" +
                          editingRows
                            .map(
                              (p) =>
                                p.symbol +
                                " " +
                                p.side +
                                " #" +
                                p.id +
                                " · " +
                                p.quantity +
                                (p.quantity === 1 ? " lot" : " lots"),
                            )
                            .join("\n"),
                      );
                    }}
                  >
                    <strong className="rounded-lg border bg-muted/40 px-3 py-3 text-sm">
                      {editingRows.length === 1
                        ? editingRows[0]!.symbol +
                          " #" +
                          editingRows[0]!.id.slice(-2) +
                          " · " +
                          editingRows[0]!.quantity +
                          (editingRows[0]!.quantity === 1 ? " lot" : " lots")
                        : editingRows.length +
                          " selected · " +
                          Array.from(new Set(editingRows.map((p) => p.symbol))).join(", ")}
                    </strong>
                    <label>
                      Action
                      <select
                        aria-label="Action"
                        value={kind}
                        onChange={(e) => {
                          choose(e.target.value);
                          notice("");
                        }}
                      >
                        {basket(editingRows) && (
                          <option value="cash">Combined TP/SL · {a.currency}</option>
                        )}
                        <option value="close">Full close</option>
                        {editingRows.length === 1 && (
                          <>
                            <option value="percent">Partial · %</option>
                            <option value="lots">Partial · lots</option>
                          </>
                        )}
                        {editingRows.every((p) => p.symbol === editingRows[0]?.symbol) && (
                          <option value="levels">Edit TP / SL</option>
                        )}
                      </select>
                    </label>
                    {kind === "levels" || kind === "cash" ? (
                      <>
                        <label>
                          TP {kind === "cash" ? a.currency : ""}{" "}
                          <input key={kind + "tp"} name="tp" type="number" min="0" step="any" />
                        </label>
                        <label>
                          SL {kind === "cash" ? a.currency : ""}{" "}
                          <input key={kind + "sl"} name="sl" type="number" min="0" step="any" />
                        </label>
                        <small>
                          {kind === "cash"
                            ? "Combined net amounts after paid commissions · positive values · blank keeps current"
                            : "Absolute prices · blank keeps current · 0 removes"}
                        </small>
                      </>
                    ) : (
                      kind !== "close" && (
                        <label>
                          {kind === "percent" ? "Percent" : "Lots"}{" "}
                          <input
                            key={kind}
                            required
                            type="number"
                            min="0"
                            step="any"
                            name="amount"
                          />
                        </label>
                      )
                    )}
                    {message && (
                      <small className="text-destructive" role="alert">
                        {message}
                      </small>
                    )}
                    {!ready && !busy && (
                      <small>Waiting for a fresh MT5 connection with trading enabled.</small>
                    )}
                    <div className="flex justify-end gap-2">
                      <Button
                        variant="outline"
                        size="lg"
                        type="button"
                        disabled={busy}
                        onClick={() => {
                          showRows([]);
                          notice("");
                        }}
                      >
                        Cancel
                      </Button>
                      <Button size="lg" type="submit" disabled={!ready}>
                        {busy ? "Sending…" : "Review"}
                      </Button>
                    </div>
                  </form>
                </DialogContent>
              </Dialog>
            )}
            {s?.positions.length ? (
              <div className="overflow-auto">
                <table>
                  <thead>
                    <tr>
                      {columns.map((h) => (
                        <th key={h}>{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {s.positions.map((raw) => {
                      const p = position(raw);
                      const live =
                        !stale &&
                        p.price != null &&
                        p.price > 0 &&
                        p.quoteAge != null &&
                        p.quoteAge >= 0 &&
                        p.quoteAge + age <= 60;
                      return (
                        <tr key={p.id}>
                          <th scope="row">
                            <label className="position-name">
                              <input
                                type="checkbox"
                                checked={selectedIds.has(raw.id)}
                                onChange={(e) =>
                                  selectRows(
                                    e.target.checked
                                      ? [...selection, raw]
                                      : selection.filter((v) => v.id !== raw.id),
                                  )
                                }
                              />{" "}
                              <b>{p.symbol}</b>
                              <span className={raw.side === "buy" ? "positive" : "negative"}>
                                {raw.side}
                              </span>
                              <small>#{raw.id.slice(-2)}</small>
                            </label>
                            <div className="trade-tools inline-actions">
                              <button disabled={!ready} onClick={() => manage([raw], "levels")}>
                                TP/SL
                              </button>
                              <button
                                disabled={!ready || !live}
                                title="Break even after paid commission"
                                onClick={() => protect(raw)}
                              >
                                BE
                              </button>
                              <button
                                disabled={!ready}
                                className="exit-position"
                                onClick={() => manage([raw], "close")}
                              >
                                Close
                              </button>
                            </div>
                          </th>
                          {[
                            p.quantity,
                            p.entry,
                            live ? p.price : "—",
                            p.tp || "—",
                            p.sl || "—",
                            live ? (
                              <>
                                {pnl(p.tpValue)}
                                <small className="pips">
                                  {live && p.tpValue != null && distance(raw, p.tp)}
                                </small>
                              </>
                            ) : (
                              "—"
                            ),
                            live ? (
                              <>
                                {pnl(p.slValue)}
                                <small className="pips">
                                  {live && p.slValue != null && distance(raw, p.sl)}
                                </small>
                              </>
                            ) : (
                              "—"
                            ),
                            cash(commissions.positions.get(p.id)),
                            <>
                              {pnl(p.profit)}
                              <small className="pips">
                                {live && p.profit != null && distance(raw, p.price)}
                              </small>
                            </>,
                          ].map((value, i) => (
                            <td key={columns[i + 1]} data-label={columns[i + 1]}>
                              {value}
                            </td>
                          ))}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : (
              s && <p>No open positions</p>
            )}
          </>
        ),
        rules: panel ?? (
          <>
            {editing ? (
              <Editor
                a={a}
                close={(saved) => {
                  edit(false);
                  if (saved) refresh();
                }}
              />
            ) : (
              <>
                <div className="bar">
                  <h2>
                    <SlidersHorizontal />
                    Account rules
                  </h2>
                  <button onClick={() => edit(true)}>Edit rules</button>
                </div>
                <dl>
                  {row("Starting balance", initial ? cash(initial) : "Not set")}
                  {row(
                    "Profit target",
                    c.profit ? amount(c.profit) : "Off",
                    c.profit && overall != null && !stale
                      ? overall >= c.profit
                        ? "Target reached"
                        : amount(c.profit - overall) + " to go"
                      : "",
                  )}
                  {row(
                    "Daily loss limit",
                    c.daily ? amount(c.daily) : "Off",
                    c.daily && level.daily == null
                      ? "Reset balance unavailable"
                      : [
                          models[c.dailyTrail],
                          recovered !== null && "Reconstructed reset",
                          remaining(
                            c.daily,
                            level.daily == null
                              ? null
                              : Math.max(level.daily, level.overall ?? -Infinity),
                          ),
                        ]
                          .filter(Boolean)
                          .join(" · "),
                  )}
                  {row(
                    "Max loss limit",
                    c.total ? amount(c.total) : "Off",
                    [
                      c.trail === "Locked"
                        ? level.locked
                          ? "Locked at " + cash(c.lockFloor)
                          : "Lock at +" + cash(c.lockTrigger)
                        : models[c.trail],
                      remaining(c.total, level.overall),
                    ]
                      .filter(Boolean)
                      .join(" · "),
                  )}
                  {row(
                    "Consistency rule",
                    c.best ? pct(c.best) + " max" : "No",
                    c.best && stats.consistency != null ? "Best day " + cash(stats.best) : "",
                  )}
                  {row(
                    "Minimum trading days",
                    c.days ? (days ?? "—") + " / " + c.days : "No",
                    c.days
                      ? c.dayGainPercent
                        ? "Net gain ≥ " + pct(c.dayGainPercent)
                        : "Trade placement"
                      : "",
                  )}
                </dl>
              </>
            )}
          </>
        ),
      }}
    />
  );
}
export default function Risk() {
  const [data, set] = useState<Feed[] | null>(null),
    [err, error] = useState(false),
    [id, select] = useState(""),
    [tick, bump] = useState(0),
    [now, time] = useState(0);
  const privacy = usePrivacy();
  useEffect(() => {
    let cancel = false,
      timer: ReturnType<typeof setTimeout>,
      last: Feed[] | null = null,
      round = 0;
    let stamp = "";
    const controller = new AbortController();
    async function read() {
      try {
        const delta = last && round++ % 300 !== 299;
        const res = await fetch("/api/risk?compact=1" + (delta ? "&live=1" : ""), {
          headers: delta ? { "x-risk-reading": stamp } : {},
          signal: controller.signal,
          cache: "no-store",
        });
        if (!res.ok) throw Error();
        if (res.status === 204) {
          if (!cancel) timer = setTimeout(read, 300);
          return;
        }
        stamp = res.headers.get("x-risk-reading") ?? "";
        const feeds: Feed[] = await res.json();
        if (cancel) return;
        if (delta)
          for (const a of feeds) {
            const old = last?.find((o) => o.id === a.id);
            if (!old || old.revision !== a.revision) {
              last = null;
              timer = setTimeout(read, 0);
              return;
            }
            if (a.offline) continue;
            a.trades = old.trades;
            a.commissions = old.commissions;
          }
        last = feeds;
        time(Date.now());
        set(feeds);
        error(false);
      } catch {
        if (!cancel) {
          error(true);
          last = null;
        }
      }
      if (!cancel) timer = setTimeout(read, last ? 300 : 1500);
    }
    void read();
    time(Date.now());
    const interval = setInterval(() => time(Date.now()), 1000);
    return () => {
      cancel = true;
      controller.abort();
      clearTimeout(timer);
      clearInterval(interval);
    };
  }, [tick]);
  const a = data?.find((x) => x.id === id) ?? data?.[0];
  if (privacy) return <main className="risk">Risk details hidden by Privacy mode.</main>;
  return (
    <main className="risk">
      <header className="bar">
        <h1>Risk management</h1>
        {a && (
          <select aria-label="Risk account" value={a.id} onChange={(e) => select(e.target.value)}>
            {data?.map((x) => (
              <option key={x.id} value={x.id}>
                {x.name} · {x.currency}
              </option>
            ))}
          </select>
        )}
      </header>
      {a ? (
        <Account key={a.id} a={a} err={err} now={now} refresh={() => bump((t) => t + 1)} />
      ) : err ? (
        "Unable to load accounts. Retrying…"
      ) : !data ? (
        "Loading…"
      ) : (
        <p>
          Connect an MT5 account in{" "}
          <a className="underline" href="/accounts">
            Accounts
          </a>
          .
        </p>
      )}
    </main>
  );
}
