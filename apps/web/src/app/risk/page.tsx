"use client";
import { useEffect, useMemo, useState } from "react";
import { usePrivacy } from "@/components/privacy";
import { position, clock, type Feed } from "@/lib/risk";
import { convertRule, tradingStats, qualifyingDays } from "@/lib/account-rules";
import "./risk.css";

const pct = (x: number) => x.toLocaleString("en-US", { maximumFractionDigits: 4 }) + "%";
const color = (x: number) => (x > 0 ? "positive" : x < 0 ? "negative" : "");
const limits = { profit: "Profit target", daily: "Daily loss limit", total: "Max loss limit" };
type Key = keyof typeof limits;
const keys = Object.keys(limits) as Key[];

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
        body: JSON.stringify({ id: a.id, initial: Number(initial), config }),
      });
      if (!res.ok) throw Error((await res.json()).error || "Check the rules and try again.");
      close(true);
    } catch (e) {
      say(e instanceof Error ? e.message : "Unable to save.");
      busy(false);
    }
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
          <h2>Account rules</h2>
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
  const { s, config: c, initial } = a;
  const [editing, edit] = useState(false);
  const stats = useMemo(() => tradingStats(a.trades, c.zone, c.reset), [a.trades, c.zone, c.reset]);
  const days = qualifyingDays(stats, c.dayGainPercent, initial);
  const age = (now - (a.samples.at(-1)?.at ?? 0)) / 1000;
  const stale = err || !s || age > c.stale || age < 0;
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
  const today = clock(c.zone, c.reset).day(now);
  const base =
    c.date === today && c.reference
      ? c.reference
      : a.monitor?.day === today
        ? a.monitor.base
        : null;
  const anchor =
    c.trail === "Static"
      ? initial
      : Math.max(
          initial,
          c.peak,
          (c.trail === "Equity" ? a.monitor?.high : a.monitor?.endHigh) ?? 0,
        );
  const floor =
    c.trail !== "Static" && c.lock ? Math.min(c.lock, anchor - c.total) : anchor - c.total;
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
  return (
    <>
      <section className="summary">
        <div>
          Balance<strong>{cash(s?.balance)}</strong>
        </div>
        <div>
          Equity<strong>{cash(s?.equity)}</strong>
        </div>
        <div>
          Open P&L<strong>{pnl(s?.floating)}</strong>
        </div>
        <div>
          Overall P&L<strong>{pnl(overall)}</strong>
        </div>
      </section>
      <section>
        <div className="bar">
          <h2>Open positions</h2>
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
        {s?.positions.length ? (
          <div className="overflow-auto">
            <table>
              <thead>
                <tr>
                  {[
                    "Symbol",
                    "Lots",
                    "Entry price",
                    "Current price",
                    "TP",
                    "SL",
                    "Gain at TP",
                    "Loss at SL",
                    "P&L",
                  ].map((h) => (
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
                      <th scope="row">{p.symbol}</th>
                      <td>{p.quantity}</td>
                      <td>{p.entry}</td>
                      <td>{live ? p.price : "—"}</td>
                      <td>{p.tp || "—"}</td>
                      <td>{p.sl || "—"}</td>
                      <td>{live ? pnl(p.tpValue) : "—"}</td>
                      <td>{live ? pnl(p.slValue) : "—"}</td>
                      <td>{pnl(p.profit)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          s && <p>No open positions</p>
        )}
      </section>
      <section>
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
              <h2>Account rules</h2>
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
                c.daily && base == null
                  ? "Reset balance unavailable"
                  : remaining(c.daily, base == null ? null : base - c.daily),
              )}
              {row(
                "Max loss limit",
                c.total ? amount(c.total) : "Off",
                remaining(c.total, initial ? floor : null),
              )}
              {row(
                "Consistency rule",
                c.best ? pct(c.best) + " max" : "No",
                c.best && stats.consistency != null ? "Best day " + pct(stats.consistency) : "",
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
      </section>
    </>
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
            a.trades = old.trades;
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
