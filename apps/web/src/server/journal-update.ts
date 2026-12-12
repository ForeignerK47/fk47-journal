import { readFileSync } from "node:fs";
import { join } from "node:path";
export const revisionPattern = /^[a-f0-9]{40}$/;
export function installedRevision(root: string) {
  try { const value = readFileSync(join(root, "JOURNAL_REVISION"), "utf8").trim(); return revisionPattern.test(value) ? value : null; } catch { return null; }
}
export async function latestRevision() {
  const response = await fetch("https://api.github.com/repos/ForeignerK47/trade-journal/actions/workflows/mt5-validation.yml/runs?branch=feature%2Fmt5-auto-sync&status=success&per_page=1", { cache: "no-store", signal: AbortSignal.timeout(10000), headers: { Accept: "application/vnd.github+json" } });
  if (!response.ok) throw new Error("GitHub update check failed (" + response.status + ")");
  const run = (await response.json()).workflow_runs?.[0];
  if (!run || run.conclusion !== "success" || run.head_branch !== "feature/mt5-auto-sync" || run.head_repository?.full_name !== "ForeignerK47/trade-journal" || !revisionPattern.test(run.head_sha)) throw new Error("No validated update found");
  return run.head_sha as string;
}
