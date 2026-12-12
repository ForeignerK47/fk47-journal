import { readFileSync } from "node:fs";
import { join } from "node:path";
export const revisionPattern = /^v(0|[1-9]\d{0,5})\.(0|[1-9]\d{0,5})\.(0|[1-9]\d{0,5})$/;
export function newerVersion(current: string, latest: string) {
  if (!revisionPattern.test(current) || !revisionPattern.test(latest)) return false;
  const a = current.slice(1).split(".").map(Number), b = latest.slice(1).split(".").map(Number);
  for (let i = 0; i < 3; i++) { if (a[i] !== b[i]) return b[i]! > a[i]!; }
  return false;
}
export function installedRevision(root: string) {
  try { const value = readFileSync(join(root, "JOURNAL_VERSION"), "utf8").trim(); return revisionPattern.test(value) ? value : null; } catch { return null; }
}
export function stableVersion(release: { draft?: boolean; prerelease?: boolean; tag_name?: string; assets?: { name: string }[] }) {
  if (release.draft !== false || release.prerelease !== false || !release.tag_name || !revisionPattern.test(release.tag_name) || !["TradeJournal-CMD.zip", "TradeJournal-CMD.zip.sha256"].every(name => release.assets?.some(a => a.name === name))) throw new Error("No complete stable release found");
  return release.tag_name;
}
export async function latestRevision() {
  const response = await fetch("https://api.github.com/repos/ForeignerK47/trade-journal/releases/latest", { cache: "no-store", signal: AbortSignal.timeout(10000), headers: { Accept: "application/vnd.github+json" } });
  if (!response.ok) throw new Error("No stable release available or GitHub unavailable (" + response.status + ")");
  return stableVersion(await response.json());
}
