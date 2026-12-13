"use client";
import { useState, useEffect, useRef, useMemo, type ReactNode } from "react";
import { usePrivacy } from "@/components/privacy";
import { analyze, fields, ratio, size, sum, type Rules, type Feed, type Limit } from "@/lib/risk";
import "./risk.css";
const fmt = (x?: number | null, n = 2) =>
  x == null || !Number.isFinite(x)
    ? "Unknown"
    : x.toLocaleString("en-US", { maximumFractionDigits: n });
const pct = (x?: number | null) => (x == null ? "Unknown" : fmt(100 * x) + "%");
const date = (x?: number | null) => (x ? new Date(x).toLocaleString() : "Unknown");
type Report = ReturnType<typeof analyze>;
function Rows({ head, rows }: { head: string[]; rows: ReactNode[][] }) {
  return (
    <div className="overflow-auto">
      <table>
        <thead>
          <tr>
            {head.map((x) => (
              <th key={x}>{x}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i}>
              {r.map((x, j) => (
                <td key={j}>{x ?? "Unknown"}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {!rows.length && <p>No observations yet.</p>}
    </div>
  );
}
function Tiles({ items }: { items: Record<string, ReactNode> }) {
  return (
    <div className="tiles">
      {Object.entries(items).map(([k, v]) => (
        <article key={k}>
          <small>{k}</small>
          <strong>{v ?? "Unknown"}</strong>
        </article>
      ))}
    </div>
  );
}
function LimitBar({
  name,
  left,
  max,
  floor,
}: {
  name: string;
  left: number | null;
  max: number;
  floor: number | null;
}) {
  return (
    <section>
      <small>{name} remaining</small>
      <strong>{fmt(left)}</strong>
      {left != null && max > 0 && <progress max={max} value={Math.max(0, max - left)} />}
      <div className="bar justify-between">
        <span>Floor {fmt(floor)}</span>
        <span>
          {left != null && max ? pct((max - left) / max) + " used" : "Set limits and reference"}
        </span>
      </div>
    </section>
  );
}
function Curve({ a, r }: { a: Feed; r: Report }) {
  const points = a.samples.filter((x) => x.at >= (r.d?.first_at ?? Infinity)),
    values = points.map((x) => x.equity);
  const low = Math.min(...values, r.dailyFloor ?? Infinity),
    high = Math.max(...values);
  const y = (v: number) => 12 + (145 * (high - v)) / (high - low || 1);
  return (
    <section>
      <h2>Intraday equity · {r.today}</h2>
      {points.length < 2 ? (
        <p>Waiting for two observed minutes.</p>
      ) : (
        <>
          <div className="bar justify-between">
            <small>High {fmt(r.d?.high)}</small>
            <small>Low {fmt(r.d?.low)}</small>
          </div>
          <svg
            viewBox="0 0 1000 175"
            width="100%"
            role="img"
            aria-label="Equity by minute with gaps in monitoring"
          >
            {r.dailyFloor != null && (
              <path d={`M0 ${y(r.dailyFloor)}H1000`} stroke="#da5151" strokeDasharray="6 4" />
            )}
            <path
              fill="none"
              stroke="var(--brand)"
              strokeWidth="2.5"
              d={points
                .map(
                  (p, i) =>
                    (!i || p.gap > a.config.stale * 1000 ? "M" : "L") +
                    (1000 * (p.at - points[0]!.at)) / (points.at(-1)!.at - points[0]!.at) +
                    " " +
                    y(p.equity),
                )
                .join(" ")}
            />
          </svg>
          <div className="bar justify-between">
            <small>{date(points[0]?.at)}</small>
            <small>Daily floor · {fmt(r.dailyFloor)}</small>
            <small>{date(points.at(-1)?.at)}</small>
          </div>
        </>
      )}
    </section>
  );
}
function Settings({ a, refresh }: { a: Feed; refresh: () => void }) {
  const [c, set] = useState(a.config),
    [msg, say] = useState(""),
    [name, setName] = useState("");
  function change(k: keyof Rules, v: number | string | boolean) {
    set({ ...c, [k]: v, ...(k === "verified" || k === "notify" ? {} : { verified: false }) });
    say("");
  }
  const field = (k: keyof Rules, label: string, type = "text") => (
    <label key={k}>
      {label}
      <input type={type} value={String(c[k])} onChange={(e) => change(k, e.target.value)} />
    </label>
  );
  const choice = (k: "basis" | "trail", label: string, opts: string[]) => (
    <label>
      {label}
      <select value={c[k]} onChange={(e) => change(k, e.target.value)}>
        {opts.map((s) => (
          <option key={s}>{s}</option>
        ))}
      </select>
    </label>
  );
  async function save() {
    try {
      if (
        c.notify &&
        (!("Notification" in window) || (await Notification.requestPermission()) !== "granted")
      ) {
        say("Desktop alerts unavailable. Disable them or allow notifications.");
        return;
      }
      const res = await fetch("/api/risk", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: a.id, config: c }),
      });
      say(res.ok ? "Saved for " + a.name : (await res.json()).error);
      if (res.ok) refresh();
    } catch {
      say("Could not save rules.");
    }
  }
  return (
    <section className="stack">
      <h2>Account rules · {a.currency}</h2>
      <p>
        Amounts use account currency. Zero disables optional limits. Percentages use balance. Trade
        counts use journal trades. Set your initial balance under Accounts.
      </p>
      <div className="tiles">
        {field("zone", "IANA time zone")}
        {field("reset", "Daily reset", "time")}
        {choice("basis", "Daily reference", ["Balance", "Equity", "Higher"])}
        {choice("trail", "Overall drawdown", ["Static", "Equity", "End of day"])}
        {field("date", "Reset override date", "date")}
        {field("from", "Session starts", "time")}
        {field("until", "Session ends", "time")}
        {field("expires", "Expiry", "date")}
        {field("reporting", "Reporting currency")}
      </div>
      <small>
        Use equal session times for unrestricted hours. Enter a confirmed reset value and date if
        monitoring started late. For trailing rules, enter the prior high before monitoring. Stale
        threshold 5–300 seconds.
      </small>
      <div className="tiles">
        {(Object.keys(fields) as Limit[]).map((k) => (
          <label key={k}>
            {fields[k]}
            <input
              type="number"
              min="0"
              step="any"
              placeholder="Off"
              value={c[k] || ""}
              onChange={(e) => change(k, Number(e.target.value))}
            />
          </label>
        ))}
      </div>
      <div className="pair">
        <label>
          Exposure groups · one per line
          <textarea
            placeholder="Indices=US100,US500"
            value={c.groups}
            onChange={(e) => change("groups", e.target.value)}
          />
        </label>
        <label>
          Restricted news windows · one per line in rule time
          <textarea
            placeholder="2026-12-15 13:25/2026-12-15 13:35"
            value={c.blackout}
            onChange={(e) => change("blackout", e.target.value)}
          />
        </label>
      </div>
      <div className="bar">
        {Object.entries({
          mandatory: "Require SL",
          noWiden: "Flag widening",
          noNight: "No overnight",
          noWeekend: "No weekends",
          notify: "Desktop alerts",
          verified: "I verified these rules",
        }).map(([k, v]) => (
          <label key={k}>
            <input
              type="checkbox"
              checked={Boolean(c[k as keyof Rules])}
              onChange={(e) => change(k as keyof Rules, e.target.checked)}
            />{" "}
            {v}
          </label>
        ))}
      </div>
      <div className="bar">
        <button className="primary" onClick={save}>
          Save rules
        </button>
        <span role="status">{msg}</span>
      </div>
      <div className="bar">
        <input
          placeholder="Local template name"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <button
          disabled={!name}
          onClick={() => {
            localStorage.setItem(
              "risk-template:" + name,
              JSON.stringify({
                ...c,
                reference: 0,
                date: "",
                peak: 0,
                verified: false,
                notify: false,
              }),
            );
            say("Saved template in this browser");
          }}
        >
          Save template
        </button>
        <button
          onClick={() => {
            const v = localStorage.getItem("risk-template:" + name);
            if (v) {
              set(JSON.parse(v));
              say("Review before saving");
            } else say("Template unavailable");
          }}
        >
          Load template
        </button>
      </div>
    </section>
  );
}
function Simulator({ a, r }: { a: Feed; r: Report }) {
  const [cost, setCost] = useState(0),
    [group, setGroup] = useState("");
  const s = a.s!,
    p = r.ps;
  const stop = (list: typeof p) =>
    sum([s.equity, ...list.map((x) => (x.down == null ? null : -x.down))]);
  const all = stop(p),
    largest = r.down == null ? null : s.equity - Math.max(0, ...p.map((x) => x.down!));
  const scenarios: Record<string, number | null> = {
    "Current equity before fees": s.equity,
    "All stops": all,
    "All targets": sum([
      s.equity,
      ...p.map((x) => (x.tpValue == null ? null : x.tpValue - x.profit)),
    ]),
    "Largest downside": largest,
    "Winners to entry": s.equity - p.reduce((n, x) => n + Math.max(0, x.profit), 0),
    "Stops plus stress": all == null ? null : all - cost,
    "Selected symbols at stops":
      group &&
      p.some((x) =>
        group
          .split(",")
          .map((y) => y.trim())
          .includes(x.symbol),
      )
        ? stop(
            p.filter((x) =>
              group
                .split(",")
                .map((y) => y.trim())
                .includes(x.symbol),
            ),
          )
        : null,
  };
  return (
    <section>
      <h2>What if?</h2>
      <div className="bar">
        <label>
          Extra spread and slippage · {a.currency}
          <input
            type="number"
            min="0"
            value={cost}
            onChange={(e) => setCost(Math.max(0, +e.target.value))}
          />
        </label>
        <label>
          Symbols moving together
          <input
            placeholder="US100,US500"
            value={group}
            onChange={(e) => setGroup(e.target.value)}
          />
        </label>
      </div>
      <Rows
        head={[
          "Scenario",
          "Equity",
          "Daily buffer",
          "Overall buffer",
          "Margin at current usage",
          "Next reset buffer*",
        ]}
        rows={Object.entries(scenarios).map(([k, v]) => [
          k,
          fmt(v),
          fmt(v != null && r.dailyFloor != null ? v - r.dailyFloor : null),
          fmt(v != null && r.floor != null ? v - r.floor : null),
          pct(ratio(v, s.margin)),
          fmt(
            v != null && a.config.daily
              ? v -
                  (a.config.basis === "Balance"
                    ? s.balance
                    : a.config.basis === "Equity"
                      ? s.equity
                      : Math.max(s.balance, s.equity)) +
                  a.config.daily
              : null,
          ),
        ])}
      />
      <small>
        * Assumes reset now, followed by the scenario. Estimates exclude future fees, gaps and
        conversion changes. Margin usage held constant.
      </small>
    </section>
  );
}
function Calculator({ a, r }: { a: Feed; r: Report }) {
  const [symbol, sym] = useState(""),
    [q, set] = useState({
      entry: 0,
      stop: 0,
      target: 0,
      budget: 0,
      percent: 0,
      unit: 0,
      min: 0.01,
      max: 100,
      step: 0.01,
      cost: 0,
      margin: 0,
    }),
    [equity, toggle] = useState(false),
    [message, msg] = useState("");
  const labels = {
    entry: "Entry",
    stop: "Stop",
    target: "Target",
    budget: "Fixed risk (overrides %)",
    percent: "Risk %",
    unit: "Cash per price unit per lot",
    min: "Minimum lot",
    max: "Maximum lot",
    step: "Volume step",
    cost: "Costs per lot incl. slippage",
    margin: "Margin per lot",
  };
  const basis = equity ? a.s?.equity : a.s?.balance;
  const result = size(
    q.budget || ((basis ?? 0) * q.percent) / 100,
    q.entry,
    q.stop,
    q.unit,
    q.step,
    q.min,
    q.max,
    q.cost,
  );
  const reward =
    result && q.target > 0 && (q.target - q.entry) * (q.entry - q.stop) > 0
      ? result.lots * (Math.abs(q.target - q.entry) * q.unit - q.cost)
      : null;
  const combined = result && r.down != null ? r.down + result.risk : null;
  const key = "risk-plan:" + a.id;
  return (
    <section className="stack">
      <h2>Position sizing · estimates only</h2>
      <div className="bar">
        <input placeholder="Symbol" value={symbol} onChange={(e) => sym(e.target.value)} />
        <select
          aria-label="Load open symbol"
          value=""
          onChange={(e) => {
            const p = r.ps.find((x) => x.id === e.target.value);
            if (p) {
              sym(p.symbol);
              set({
                ...q,
                entry: p.price ?? 0,
                stop: p.sl,
                target: p.tp,
                unit: p.perUnit ?? 0,
                step: p.step ?? 0,
                min: p.minLot ?? 0,
                max: p.maxLot ?? 0,
                margin: p.lotMargin ?? 0,
              });
            }
          }}
        >
          <option value="">Load broker values</option>
          {r.ps.map((p) => (
            <option key={p.id} value={p.id}>
              {p.symbol} #{p.id}
            </option>
          ))}
        </select>
        <label>
          <input type="checkbox" checked={equity} onChange={(e) => toggle(e.target.checked)} /> Use
          equity
        </label>
      </div>
      <div className="tiles">
        {(Object.keys(q) as (keyof typeof q)[]).map((k) => (
          <label key={k}>
            {labels[k]}
            <input
              type="number"
              min="0"
              step="any"
              value={q[k] || ""}
              onChange={(e) => set({ ...q, [k]: Math.max(0, +e.target.value) })}
            />
          </label>
        ))}
      </div>
      {result ? (
        <>
          <Tiles
            items={{
              [q.entry > q.stop ? "Buy lots" : "Sell lots"]: result.lots,
              Risk: fmt(result.risk),
              Reward: fmt(reward),
              "Reward / risk": fmt(ratio(reward, result.risk)),
              Costs: fmt(result.lots * q.cost),
              Margin: fmt(q.margin ? result.lots * q.margin : null),
              "Combined risk": fmt(combined),
              "Daily buffer after stops": fmt(
                r.buffer != null && combined != null ? r.buffer - combined : null,
              ),
              "Current symbol risk": fmt(
                sum(r.ps.filter((p) => p.symbol === symbol).map((p) => p.risk)),
              ),
            }}
          />
          {(combined != null && [r.buffer, r.overall].some((b) => b != null && combined >= b)) ||
          (a.config.per && result.risk >= (a.config.per * a.s!.balance) / 100) ||
          (a.config.combined &&
            combined != null &&
            combined >= (a.config.combined * a.s!.balance) / 100) ? (
            <p className="flag">Projected risk reaches a configured limit.</p>
          ) : null}
          <button onClick={() => navigator.clipboard.writeText(String(result.lots))}>
            Copy lots
          </button>
        </>
      ) : (
        <small>
          Enter valid prices, risk and lot specifications. Below-minimum sizes are excluded.
        </small>
      )}
      <div className="bar">
        <button
          onClick={() => {
            localStorage.setItem(key, JSON.stringify({ q, symbol, equity }));
            msg("Saved in this browser");
          }}
        >
          Save plan
        </button>
        <button
          onClick={() => {
            const v = localStorage.getItem(key);
            if (v) {
              const t = JSON.parse(v);
              set(t.q);
              sym(t.symbol);
              toggle(t.equity);
            } else msg("No plan saved");
          }}
        >
          Restore plan
        </button>
        {message}
      </div>
    </section>
  );
}
function Portfolio({ all }: { all: { a: Feed; r: Report }[] }) {
  const rates = all.map(({ a }) =>
    a.currency === all[0]!.a.config.reporting
      ? 1
      : a.config.reporting === all[0]!.a.config.reporting
        ? a.config.fx
        : 0,
  );
  const aggregate = (read: (a: Feed, r: Report) => number | null | undefined) =>
    fmt(
      sum(
        all.map(({ a, r }, i) => {
          const n = read(a, r);
          return n == null || !rates[i] || !r.fresh ? null : n * rates[i]!;
        }),
      ),
    );
  const symbols = all.flatMap(({ r }) => [...new Set(r.ps.map((p) => p.symbol + " " + p.side))]);
  const instruments = [...new Set(all.flatMap(({ r }) => r.ps.map((p) => p.symbol)))];
  const closest = all
    .flatMap(({ a, r }) =>
      r.buffer == null || !r.fresh || !a.config.daily
        ? []
        : [{ name: a.name, left: r.buffer / a.config.daily }],
    )
    .sort((x, y) => x.left - y.left)[0];
  return (
    <section>
      <h2>Connected accounts · {all[0]!.a.config.reporting} totals</h2>
      <Tiles
        items={{
          Equity: aggregate((a) => a.s?.equity),
          Floating: aggregate((a) => a.s?.floating),
          Downside: aggregate((_, r) => r.down),
          Exposure: aggregate((_, r) => r.gross),
        }}
      />
      <Rows
        head={[
          "Account",
          "Currency",
          "Equity",
          "Daily buffer",
          "Open downside",
          "Exposure",
          "Status",
        ]}
        rows={all.map(({ a, r }) => [
          a.name,
          a.currency,
          fmt(a.s?.equity),
          fmt(r.buffer),
          fmt(r.down),
          fmt(r.gross),
          r.status,
        ])}
      />
      <p>
        Smallest relative daily buffer ·{" "}
        {closest ? closest.name + " (" + pct(closest.left) + ")" : "Unknown"}
      </p>
      <Rows
        head={["Instrument", "Combined exposure", "Combined downside"]}
        rows={instruments.map((k) => [
          k,
          aggregate((_, r) => sum(r.ps.filter((p) => p.symbol === k).map((p) => p.exposure))),
          aggregate((_, r) => sum(r.ps.filter((p) => p.symbol === k).map((p) => p.down))),
        ])}
      />
      <p>
        Repeated directions ·{" "}
        {[...new Set(symbols.filter((v, i) => symbols.indexOf(v) !== i))].join(", ") || "None"}
      </p>
      <small>
        Totals require fresh accounts and matching reporting currencies with manually verified
        conversion rates.
      </small>
    </section>
  );
}
function Positions({ a, r }: { a: Feed; r: Report }) {
  return (
    <>
      <section>
        <h2>Open positions · {r.ps.length}</h2>
        <Rows
          head={[
            "Symbol",
            "Side",
            "Lots",
            "Entry",
            "Current",
            "Stop",
            "Target",
            "Floating",
            "Stop risk",
            "Risk %",
            "Downside",
            "Locked",
            "Reward",
            "First R:R",
            "Remaining R:R",
            "Current R",
            "SL points",
            "Minutes",
            "Quote age",
          ]}
          rows={r.ps.map((p) => {
            const f = a.first[p.id];
            return [
              tradeLink(a, p.id, p.symbol, Date.now()),
              p.side,
              p.quantity,
              p.entry,
              p.price,
              p.sl ? (p.sl === p.entry ? "Entry stop" : p.sl) : "No SL",
              p.tp || "No TP",
              fmt(p.profit),
              fmt(p.risk),
              pct(ratio(p.risk, a.s?.balance)),
              fmt(p.down),
              fmt(p.locked),
              fmt(p.tpValue),
              fmt(ratio(f?.reward, f?.risk)),
              fmt(p.remainingRR),
              fmt(ratio(p.profit, f?.risk)),
              p.sl && p.point ? fmt(Math.abs(p.entry - p.sl) / p.point) : null,
              p.age != null ? fmt(p.age / 60) : null,
              p.quoteAge != null ? p.quoteAge + "s" : null,
            ];
          })}
        />
        <small>
          First R uses the first observed stop. Stop risk measures loss from entry. Downside
          measures additional loss from current equity. Locked amounts are estimates before costs.
        </small>
      </section>
      <section>
        <h2>Directional exposure</h2>
        <Tiles
          items={{
            Long: fmt(sum(r.ps.filter((p) => p.sign === 1).map((p) => p.exposure))),
            Short: fmt(sum(r.ps.filter((p) => p.sign === -1).map((p) => p.exposure))),
          }}
        />
        {r.legs.length > 0 && (
          <>
            <Rows
              head={["FX leg", "Net equivalent · " + a.currency]}
              rows={r.legs.map(([k, v]) => [k, fmt(v)])}
            />
            <small>
              Quoted forex positions only. Opposing legs are netted at current estimated values.
            </small>
          </>
        )}
      </section>
      <section>
        <h2>Exposure by group · estimated gross value</h2>
        {r.gross != null
          ? r.groups.map(([k, v]) => (
              <div key={k}>
                {k} · {fmt(v)} · {pct(ratio(v, r.gross))}
                <progress max={r.gross || 1} value={v} />
              </div>
            ))
          : "Missing symbol data"}
        <Rows
          head={["Instrument", "Direction", "Estimated exposure", "Share"]}
          rows={r.ps.map((p) => [
            p.symbol,
            p.side,
            fmt(p.exposure),
            pct(ratio(p.exposure, r.gross)),
          ])}
        />
      </section>
    </>
  );
}
function tradeLink(a: Feed, id: string, symbol: string, at: number) {
  const matches = a.trades.filter(
    (t) => t.positionId === id && t.symbol === symbol && Date.parse(t.openedAt) <= at,
  );
  const label = symbol + " #" + id;
  const t = matches.at(-1);
  return t ? (
    <a className="underline" href={"/trades/" + encodeURIComponent(t.key)}>
      {label}
    </a>
  ) : (
    label
  );
}
function History({ a, r }: { a: Feed; r: Report }) {
  const days = r.history.slice().reverse();
  const symbols = [...new Set(r.ps.map((p) => p.symbol))].slice(0, 12);
  const returns = (symbol: string) => {
    const prices = new Map<number, number>();
    for (const x of a.samples) {
      const v = JSON.parse(x.quotes)[symbol];
      if (typeof v === "number" && v > 0) prices.set(Math.floor(x.at / 60000), v);
    }
    const values = new Map<number, number>();
    for (const [k, p] of prices) if (prices.has(k - 1)) values.set(k, p / prices.get(k - 1)! - 1);
    return values;
  };
  const series = useMemo(
    () => symbols.map(returns),
    [a.id, a.samples.length, Math.floor((a.samples.at(-1)?.at ?? 0) / 60000), symbols.join(",")],
  );
  return (
    <>
      <section>
        <h2>Recorded breaches · confirmed rules at observation</h2>
        <Rows
          head={["Time", "Limit", "Equity", "Floor"]}
          rows={(a.monitor?.breaches ?? [])
            .slice()
            .reverse()
            .map((b) => [date(b.at), b.kind, fmt(b.equity), fmt(b.floor)])}
        />
      </section>
      <section>
        <h2>Observed risk by trading day</h2>
        <Rows
          head={[
            "Date",
            "High",
            "Low",
            "High to low range",
            "Last equity",
            "Peak sampled risk",
            "Peak margin",
            "Longest gap",
            "Max observed drawdown",
            "Recovery",
            "Minutes near floor",
            "Daily floor touched",
            "Overall floor touched",
          ]}
          rows={days.map((h) => [
            h.date,
            fmt(h.high),
            fmt(h.low),
            fmt(h.high - h.low),
            fmt(h.equity),
            fmt(h.peakRisk),
            fmt(h.peakMargin),
            fmt(h.gap / 1000) + "s",
            fmt(h.drawdown),
            h.recovery == null ? "—" : fmt(h.recovery / 60000) + "m",
            h.near,
            h.dailyHit == null ? "Unknown" : h.dailyHit ? "Yes" : "Not observed",
            h.overallHit == null ? "Unknown" : h.overallHit ? "Yes" : "Not observed",
          ])}
        />
        <small>
          Up to 46,080 observed minutes. History uses the current rules. Missing periods cannot
          certify compliance.
        </small>
      </section>
      <section>
        <h2>Correlation · observed one-minute price returns</h2>
        <Rows
          head={["Symbol", ...symbols]}
          rows={symbols.map((symbol, i) => [
            symbol,
            ...series.map((y) => fmt(correlation(series[i]!, y))),
          ])}
        />
        <small>Requires 30 overlapping returns. Observations cover open positions only.</small>
      </section>
      <section>
        <h2>Initial risk by symbol, weekday and session hour</h2>
        <Rows
          head={["Group", "Observations", "Mean risk", "Largest risk"]}
          rows={r.breakdown.map(([k, x]) => [
            k,
            x.length,
            fmt(sum(x)! / x.length),
            fmt(Math.max(...x)),
          ])}
        />
      </section>
      <section>
        <h2>Position timeline</h2>
        <Rows
          head={["Observed at", "Symbol", "Change", "Lots", "SL", "TP", "Stop risk"]}
          rows={a.events
            .slice()
            .reverse()
            .map((x) => [
              date(x.at),
              tradeLink(a, x.id, x.symbol, x.at),
              x.action,
              x.volume,
              x.sl || "—",
              x.tp || "—",
              fmt(x.risk),
            ])}
        />
      </section>
    </>
  );
}
function correlation(x: Map<number, number>, y: Map<number, number>) {
  const pairs = [...x].filter(([k]) => y.has(k));
  if (pairs.length < 30) return null;
  const mx = pairs.reduce((s, [, v]) => s + v, 0) / pairs.length,
    my = pairs.reduce((s, [k]) => s + y.get(k)!, 0) / pairs.length;
  let xx = 0,
    yy = 0,
    xy = 0;
  for (const [k, v] of pairs) {
    const a = v - mx,
      b = y.get(k)! - my;
    xx += a * a;
    yy += b * b;
    xy += a * b;
  }
  return ratio(xy, Math.sqrt(xx * yy));
}
function Overview({ a, r }: { a: Feed; r: Report }) {
  const s = a.s!,
    c = a.config;
  return (
    <>
      <Tiles
        items={{
          Balance: fmt(s.balance),
          Equity: fmt(s.equity),
          "Floating P&L": fmt(s.floating),
          "Open downside": fmt(r.down),
          "Gross exposure": fmt(r.gross),
          "Margin level": pct(ratio(s.equity, s.margin)),
        }}
      />
      <div className="pair">
        <LimitBar
          name="Daily"
          left={r.buffer}
          max={Math.min(...[c.daily, c.personal].filter(Boolean))}
          floor={r.dailyFloor}
        />
        <LimitBar name="Overall" left={r.overall} max={c.total} floor={r.floor} />
      </div>
      <Curve a={a} r={r} />
      <Tiles
        items={{
          "Today vs reset": fmt(r.pnl),
          "Target progress": pct(ratio(r.pnl, c.target)),
          "Daily target": c.target ? fmt(c.target) : "Off",
          "Day high": fmt(r.d?.high),
          "Day low": fmt(r.d?.low),
          "From day high": fmt(r.give),
          "Profit given back": pct(r.back),
          "High-water mark": fmt(r.peak),
          "Recovery to peak": pct(ratio(r.peak - s.equity, s.equity)),
          "Weekly realized": fmt(r.weekPL),
          "Monthly realized": fmt(r.monthPL),
          "Trades today": r.opened + " / " + (c.count || "—"),
          "Cooldown remaining": fmt(Math.ceil(r.cooldown / 60000)) + " min",
          "Loss streak": r.streak,
        }}
      />
      <section>
        <h2>Margin and leverage</h2>
        <Tiles
          items={{
            Used: fmt(s.margin),
            Free: fmt(s.free),
            Utilization: pct(ratio(s.margin, s.equity)),
            "Account leverage": s.leverage ? "1 ∶ " + s.leverage : null,
            "Effective leverage": fmt(ratio(r.gross, s.equity)),
            "Net exposure": fmt(r.net),
            ["Margin call " + (s.mode === 0 ? "%" : a.currency)]: fmt(s.call),
            ["Stop out " + (s.mode === 0 ? "%" : a.currency)]: fmt(s.stopOut),
          }}
        />
      </section>
      <section>
        <h2>Program progress · closed trades</h2>
        <Tiles
          items={{
            "Trading days": r.days + " / " + (c.days || "—"),
            "Best day share": pct(r.best),
            "Net profit": fmt(r.total),
            "Profit threshold": c.profit ? fmt(c.profit) : "Off",
            "Inactive days": fmt(r.inactive),
            "Payout review": !c.profit
              ? "Unset"
              : r.total >= c.profit && r.days >= c.days && !r.violations.length && !r.missing.length
                ? "Check with firm"
                : "Pending",
          }}
        />
      </section>
      <section>
        <h2>Data quality</h2>
        <p>
          Snapshot {date(a.samples.at(-1)?.at)} · Full reconciliation {date(a.full)} · {r.gaps} days
          with gaps
        </p>
        <p>
          Downside coverage {r.ps.filter((p) => p.down != null).length} / {r.ps.length} · Reset base{" "}
          {fmt(r.base)} · {c.basis} · {c.trail} drawdown
        </p>
        <small>
          Read-only estimates. Verify limits with your broker. Changes between observations can be
          missed.
        </small>
      </section>
    </>
  );
}
export default function Risk() {
  const [data, set] = useState<Feed[] | null>(null),
    [err, error] = useState(false),
    [id, select] = useState(""),
    [tab, show] = useState("Overview"),
    [tick, bump] = useState(0),
    [now, time] = useState(0);
  const privacy = usePrivacy(),
    sent = useRef(new Map<string, string>());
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
        const res = await fetch("/api/risk" + (delta ? "?live=1" : ""), {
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
            if (a.samples.length)
              a.samples = old.samples
                .filter((x) => x.at < a.samples[0]!.first_at)
                .concat(a.samples)
                .slice(-46080);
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
  const all = useMemo(() => data?.map((a) => ({ a, r: analyze(a, now) })) ?? [], [data, now]);
  useEffect(() => {
    for (const { a, r } of all) {
      const key = JSON.stringify([r.status, r.warnings, r.violations, r.missing, err]);
      if (
        !privacy &&
        a.config.notify &&
        "Notification" in window &&
        Notification.permission === "granted" &&
        sent.current.get(a.id) !== key &&
        (err || r.status !== "Within observed limits")
      ) {
        try {
          new Notification("Journal risk · " + a.name, {
            body: err
              ? "Feed unavailable"
              : [r.status, ...r.violations, ...r.missing, ...r.warnings].join(" · "),
            tag: "risk-" + a.id,
          });
        } catch {}
      }
      sent.current.set(a.id, key);
    }
  }, [all, privacy, err]);
  const current = all.find((x) => x.a.id === id) ?? all[0];
  if (privacy) return <main className="risk">Risk details hidden by Privacy mode.</main>;
  if (!current)
    return (
      <main className="risk">
        <h1>Risk management</h1>
        {err ? (
          "Unable to load accounts. Retrying…"
        ) : !data ? (
          "Loading…"
        ) : (
          <p>
            Connect an MT5 account in{" "}
            <a className="underline" href="/accounts">
              Accounts
            </a>{" "}
            to begin monitoring.
          </p>
        )}
      </main>
    );
  const { a, r } = current,
    c = a.config;
  const tabs = ["Overview", "Positions", "Simulator", "History", "Portfolio", "Rules"];
  return (
    <main className="risk stack">
      <div className="bar">
        <h1>Risk management</h1>
        <select aria-label="Risk account" value={a.id} onChange={(e) => select(e.target.value)}>
          {all.map((x) => (
            <option key={x.a.id} value={x.a.id}>
              {x.a.name} · {x.a.currency}
            </option>
          ))}
        </select>
        <button onClick={() => bump(tick + 1)}>Refresh</button>
      </div>
      <div className="bar">
        {tabs.map((t) => (
          <button key={t} aria-pressed={tab === t} onClick={() => show(t)}>
            {t}
          </button>
        ))}
      </div>
      {err ? (
        <p role="alert">Feed unavailable. Retrying…</p>
      ) : (
        <div className="stack" key={a.id}>
          <section>
            <div className="bar justify-between">
              <b className={r.status === "Within observed limits" ? "text-emerald-600" : "flag"}>
                {r.status}
              </b>
              <span>
                {r.fresh ? "Connected" : "Stale or unavailable"} ·{" "}
                {Number.isFinite(r.age) ? Math.ceil(r.age) + "s" : "—"} · {r.today} · Reset in{" "}
                {Math.ceil((r.resetAt - now) / 60000)} min · {c.zone}
              </span>
            </div>
            <div className="bar mt-3">
              {[...r.violations, ...r.warnings, ...r.missing].map((v, i) => (
                <span className="flag" key={i}>
                  {v}
                </span>
              ))}
            </div>
            <details>
              <summary className="cursor-pointer mt-2">
                Checks within limits · {r.passed.length} of {r.passed.length + r.violations.length}{" "}
                assessed
              </summary>
              {r.passed.join(" · ")}
            </details>
          </section>
          {tab === "Rules" ? (
            <Settings a={a} refresh={() => bump(tick + 1)} />
          ) : tab === "Portfolio" ? (
            <Portfolio all={all} />
          ) : !a.s ? (
            <p>Awaiting first MT5 snapshot. Confirm the EA is running.</p>
          ) : (
            <>
              {!r.fresh && (
                <p className="flag">Historical snapshot only. Live values are unavailable.</p>
              )}
              {tab === "Overview" && <Overview a={a} r={r} />}
              {tab === "Positions" && <Positions a={a} r={r} />}
              {tab === "Simulator" && (
                <>
                  <Simulator a={a} r={r} />
                  <Calculator a={a} r={r} />
                </>
              )}
              {tab === "History" && <History a={a} r={r} />}
            </>
          )}
        </div>
      )}
    </main>
  );
}
