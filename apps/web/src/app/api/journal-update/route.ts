import { bad, handler, ok, requireValue } from "@/server/api";
import {
  buildLabel,
  UpdateCheckError,
  installedRevision,
  latestRevision,
  revisionPattern,
  newerVersion,
} from "@/server/journal-update";
import { writeFileSync } from "node:fs";
export const dynamic = "force-dynamic";
export const GET = handler(async (request: Request) => {
  const root = process.env.JOURNAL_INSTALL_ROOT;
  if (new URL(request.url).searchParams.get("local") === "1")
    return ok({ label: buildLabel(root) });
  const current = root ? installedRevision(root) : null;
  let latest;
  try {
    latest = await latestRevision();
  } catch (error) {
    if (error instanceof UpdateCheckError) return bad(error.message, 502);
    throw error;
  }
  return ok({
    current,
    latest,
    available: !!current && newerVersion(current, latest),
    supported: process.platform === "win32" && !!current && !!process.env.JOURNAL_UPDATE_REQUEST,
  });
});
export const POST = handler(async (request: Request) => {
  requireValue(
    request.headers.get("origin") === "http://127.0.0.1:3000" &&
      request.headers.get("host") === "127.0.0.1:3000" &&
      request.headers.get("sec-fetch-site") === "same-origin" &&
      request.headers.get("content-type")?.startsWith("application/json"),
    "Same-origin local JSON required",
  );
  const root = process.env.JOURNAL_INSTALL_ROOT;
  const marker = process.env.JOURNAL_UPDATE_REQUEST;
  requireValue(process.platform === "win32" && root && marker, "Start using Start-Journal.cmd");
  const current = installedRevision(root);
  const { revision } = await request.json();
  requireValue(
    current &&
      typeof revision === "string" &&
      revisionPattern.test(revision) &&
      newerVersion(current, revision) &&
      revision === (await latestRevision()),
    "Update changed; check again",
  );
  try {
    writeFileSync(marker, revision, { flag: "wx" });
  } catch {
    return bad(
      "Cannot queue update. Check the launcher window and temporary folder permissions.",
      503,
    );
  }
  return ok({ queued: true });
});
