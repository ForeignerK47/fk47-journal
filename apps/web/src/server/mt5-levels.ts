import { getSetting, setSetting } from "./settings";
import type { validateMt5Snapshot } from "./mt5-snapshot";
type Level = { id: string; symbol: string; sl: number; tp: number; observedAt: string };
type State = { current: Level[]; history: Level[] };
const key = (id: string) => "mt5Levels:" + id;
export function mt5Levels(id: string): State {
  return JSON.parse(getSetting(key(id)) ?? '{"current":[],"history":[]}');
}
export function recordMt5Levels(
  id: string,
  snapshot: ReturnType<typeof validateMt5Snapshot>,
  observedAt: string,
) {
  const state = mt5Levels(id);
  const previous = new Map(state.current.map((p) => [p.id, p]));
  const current = snapshot.positions.map((p) => ({
    id: p.id,
    symbol: p.symbol,
    sl: p.sl,
    tp: p.tp,
    observedAt,
  }));
  const changes = current.filter((p) => {
    const old = previous.get(p.id);
    return !old || old.sl !== p.sl || old.tp !== p.tp;
  });
  if (
    changes.length ||
    current.length !== state.current.length ||
    current.some((p) => !previous.has(p.id))
  )
    setSetting(key(id), JSON.stringify({ current, history: [...state.history, ...changes] }));
}
