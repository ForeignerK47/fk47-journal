import { readFileSync } from "node:fs";
import { join } from "node:path";
export class UpdateCheckError extends Error {}
export const revisionPattern = /^v(0|[1-9]\d{0,5})\.(0|[1-9]\d{0,5})\.(0|[1-9]\d{0,5})$/;
export function newerVersion(current: string, latest: string) {
  if (!revisionPattern.test(current) || !revisionPattern.test(latest)) return false;
  const a = current.slice(1).split(".").map(Number),
    b = latest.slice(1).split(".").map(Number);
  for (let i = 0; i < 3; i++) {
    if (a[i] !== b[i]) return b[i]! > a[i]!;
  }
  return false;
}
export function installedRevision(root: string) {
  try {
    const value = readFileSync(join(root, "JOURNAL_VERSION"), "utf8").trim();
    return revisionPattern.test(value) ? value : null;
  } catch {
    return null;
  }
}
export function stableVersion(release: {
  draft?: boolean;
  prerelease?: boolean;
  tag_name?: string;
  assets?: { name: string }[];
}) {
  if (
    release.draft !== false ||
    release.prerelease !== false ||
    !release.tag_name ||
    !revisionPattern.test(release.tag_name) ||
    !["The-Journal-Lab.zip", "The-Journal-Lab.zip.sha256"].every(
      (name) => release.assets?.filter((a) => a.name === name).length === 1,
    )
  )
    throw new UpdateCheckError("No complete stable release found");
  return release.tag_name;
}
async function fetchLatestRevision() {
  let response: Response;
  try {
    response = await fetch(
      "https://api.github.com/repos/ForeignerK47/the-journal-lab/releases/latest",
      {
        cache: "no-store",
        signal: AbortSignal.timeout(10000),
        headers: { Accept: "application/vnd.github+json" },
      },
    );
  } catch {
    throw new UpdateCheckError("Unable to connect to GitHub. Try again later.");
  }
  if (response.status === 404)
    throw new UpdateCheckError("No published stable release found (or repository unavailable).");
  if (
    response.status === 429 ||
    (response.status === 403 &&
      (response.headers.get("x-ratelimit-remaining") === "0" ||
        response.headers.has("retry-after")))
  )
    throw new UpdateCheckError("GitHub API rate limit reached. Try again later.");
  if (response.status === 403)
    throw new UpdateCheckError("GitHub denied the update request (403). Try again later.");
  if (!response.ok)
    throw new UpdateCheckError("GitHub update check failed (" + response.status + ").");
  return stableVersion(await response.json());
}

// Coalesce simultaneous checks and avoid exhausting GitHub's anonymous quota.
let cached: { version: string; until: number } | undefined;
let pending: Promise<string> | undefined;
let failure: { error: Error; until: number } | undefined;
export async function latestRevision() {
  if (cached && Date.now() < cached.until) return cached.version;
  if (failure && Date.now() < failure.until) throw failure.error;
  if (pending) return pending;
  pending = fetchLatestRevision()
    .then((version) => {
      cached = { version, until: Date.now() + 60_000 };
      failure = undefined;
      return version;
    })
    .catch((cause: unknown) => {
      const error = cause instanceof Error ? cause : new Error("Update check failed");
      failure = { error, until: Date.now() + 60_000 };
      throw error;
    })
    .finally(() => {
      pending = undefined;
    });
  return pending;
}

// Only packaged CI artifacts have a revision without a stable release tag.
export function buildLabel(root: string | undefined) {
  if (!root) return "Unversioned installation";
  const version = installedRevision(root);
  if (version) return version;
  try {
    const revision = readFileSync(join(root, "JOURNAL_REVISION"), "utf8").trim();
    if (/^[a-f0-9]{40}$/i.test(revision)) return "Development build (" + revision.slice(0, 7) + ")";
  } catch {
    /* A source checkout may have no revision file. */
  }
  return "Unversioned installation";
}
