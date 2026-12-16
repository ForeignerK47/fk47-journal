import { db } from "@/db";
import { requireValue } from "./api";
import type { Mt5Binding } from "./mt5-connections";
import type { Snapshot, Position } from "@/lib/risk";
import { getSetting, setSetting } from "./settings";
import { randomInt } from "node:crypto";
type State = { auto?: boolean; wire?: string; expires?: number; seq?: number; status?: string };
function key(b: Mt5Binding) {
  return "execution-v2:" + b.accountId + ":" + b.hash.slice(0, 16);
}
function read(b: Mt5Binding): State {
  return JSON.parse(getSetting(key(b)) || "{}");
}
function save(b: Mt5Binding, s: State) {
  setSetting(key(b), JSON.stringify(s));
}
export function canRetryHistory(b: Mt5Binding) {
  const s = read(b);
  return !s.auto && (!s.expires || s.expires < Date.now());
}
export function controls(b: Mt5Binding) {
  const s = read(b);
  return {
    auto: !!s.auto,
    status:
      s.expires && Date.now() > s.expires
        ? s.wire
          ? "Expired before delivery"
          : "Result unknown · check MT5"
        : s.status?.startsWith("MT5 confirmed")
          ? undefined
          : s.status,
  };
}
type Action = {
  auto?: boolean;
  target?: number;
  milestoneLoss?: number;
  kind: string;
  positions: Position[];
  amount?: number;
  sl?: number;
  tp?: number;
};
export function encode(a: Action, live: Position[]) {
  requireValue(
    Array.isArray(a.positions) && a.positions.length > 0 && a.positions.length <= 30,
    "Select 1–30 positions.",
  );
  const selected = new Set<string>();
  return a.positions
    .map((old) => {
      const p = live.find((v) => v.id === old?.id);
      requireValue(
        p &&
          /^\d+$/.test(p.id) &&
          !selected.has(p.id) &&
          p.symbol === old.symbol &&
          p.side === old.side &&
          p.quantity === old.quantity &&
          p.entry === old.entry &&
          p.sl === old.sl &&
          p.tp === old.tp,
        "Position changed. Refresh and review.",
      );
      selected.add(p.id);
      let lots = 0,
        sl = -1,
        tp = -1;
      if (a.kind === "levels") {
        requireValue(
          p.symbol === a.positions[0]!.symbol && (a.sl != null || a.tp != null),
          "Choose one symbol and enter a level.",
        );
        for (const v of [a.sl, a.tp])
          requireValue(v === undefined || (Number.isFinite(v) && v >= 0), "Invalid level.");
        sl = a.sl ?? -1;
        tp = a.tp ?? -1;
      } else if (a.kind === "percent" || a.kind === "lots") {
        const n = a.amount,
          step = p.step ?? 0,
          min = p.minLot ?? step;
        requireValue(
          a.positions.length === 1 && Number.isFinite(n) && n! > 0 && step > 0,
          "Enter a partial size.",
        );
        const raw = a.kind === "percent" ? (p.quantity * n!) / 100 : n!;
        lots = Number((Math.round(raw / step) * step).toFixed(8));
        requireValue(
          Math.abs(raw - lots) < 1e-9 &&
            lots > 0 &&
            lots < p.quantity &&
            lots >= min &&
            p.quantity - lots >= min - 1e-9,
          "Invalid partial size. Use a multiple of " +
            step +
            " and leave at least " +
            min +
            " lots.",
        );
      } else requireValue(a.kind === "close", "Unknown action.");
      return [p.id, p.side, p.quantity, p.entry, p.sl, p.tp, a.kind, lots, sl, tp].join(",");
    })
    .join(";");
}
export function submit(b: Mt5Binding, a: Action) {
  return db.$client
    .transaction(() => {
      const state = read(b);
      if (a.kind === "auto" && a.auto === false) {
        state.auto = false;
        save(b, state);
        return;
      }
      const row = db.$client
        .prepare(
          "select snapshot_json s,last_sync_at atime,config from accounts join risk_state on account=id where id=? and archived_at is null",
        )
        .get(b.accountId) as { s: string; atime: string; config: string } | undefined;
      const live: Snapshot = JSON.parse(row?.s || "null");
      requireValue(
        row && Math.abs(Date.now() - Date.parse(row.atime)) < 5000 && live?.execution === 1,
        "Connect JournalLabSync 1.202 with Algo Trading enabled.",
      );
      if (a.kind === "auto") {
        requireValue(
          a.auto === true &&
            live.dual === 1 &&
            ((a.target ?? 0) > 0 || (a.milestoneLoss ?? 0) > 0) &&
            a.milestoneLoss === JSON.parse(row.config || "{}")?.milestoneLoss &&
            a.target === JSON.parse(row.config || "{}")?.target,
          "Check JournalLabSync 1.202 and set at least one positive daily limit.",
        );
        state.auto = true;
      } else {
        requireValue(!state.expires || state.expires < Date.now(), "Wait for the previous result.");
        state.wire = encode(a, live.positions);
        state.seq = randomInt(1, 2147483647);
        state.expires = Date.now() + 5000;
        state.status = "Waiting for MT5";
      }
      save(b, state);
    })
    .immediate();
}
export function dispatch(b: Mt5Binding, s?: Snapshot) {
  return db.$client.transaction(() => {
    const state = read(b);
    let command = "0";
    if (state.seq && s?.ack === state.seq) {
      state.status =
        s.failed === 0 ? "MT5 confirmed · check positions" : "Incomplete · check MT5 Experts";
      delete state.seq;
      delete state.expires;
      delete state.wire;
      save(b, state);
    } else if (s?.execution === 1 && state.wire && state.expires! > Date.now()) {
      command = state.seq + "|" + state.wire;
      delete state.wire;
      state.status = "Sent · awaiting MT5";
      state.expires = Date.now() + 30000;
      save(b, state);
    }
    return { command, auto: state.auto === true && s?.execution === 1 && s.dual === 1 };
  })();
}
