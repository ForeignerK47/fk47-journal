import { RequestError, requireValue } from "./api";

// Reuse ICU setup across a batch, with bounded memory across accounts.
let cached: { zone: string; formatter: Intl.DateTimeFormat } | undefined;
export function brokerFormatter(zone: string) {
  if (cached?.zone === zone) return cached.formatter;
  try {
    const f = new Intl.DateTimeFormat("en-GB", {
      timeZone: zone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hourCycle: "h23",
    });
    cached = { zone, formatter: f };
    return f;
  } catch (error) {
    if (error instanceof RangeError) throw new RequestError("Invalid broker timezone.");
    throw error;
  }
}

export function mt5Utc(wall: number, offset: number, zone?: string): number {
  requireValue(Number.isSafeInteger(wall) && Math.abs(wall) < 4200000000000, "Invalid timestamp.");
  if (!zone) return wall - offset * 60000;
  const f = brokerFormatter(zone);
  const local = (t: number) => {
    const p = Object.fromEntries(f.formatToParts(t).map((x) => [x.type, x.value]));
    return Date.UTC(
      Number(p.year),
      Number(p.month) - 1,
      Number(p.day),
      Number(p.hour),
      Number(p.minute),
      Number(p.second),
      ((t % 1000) + 1000) % 1000,
    );
  };
  const candidates = new Set<number>();
  for (const shift of [-86400000, 0, 86400000]) {
    const probe = wall + shift;
    const t = wall - (local(probe) - probe);
    if (local(t) === wall) candidates.add(t);
  }
  if (candidates.size !== 1)
    throw new RequestError(
      "Ambiguous or nonexistent broker wall time; verify broker history before importing.",
    );
  return [...candidates][0]!;
}
