import { handler, ok, requireValue } from "@/server/api";
import {
  installedRevision,
  latestRevision,
  revisionPattern,
  newerVersion,
} from "@/server/journal-update";
import { writeFileSync } from "node:fs";
export const dynamic = "force-dynamic";
export const GET = handler(async () => {
  const root = process.env.JOURNAL_INSTALL_ROOT;
  const current = root ? installedRevision(root) : null;
  const latest = await latestRevision();
  return ok({
    current,
    latest,
    available: !!current && newerVersion(current, latest),
    supported: !!current && !!process.env.JOURNAL_UPDATE_REQUEST,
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
  writeFileSync(marker, revision, { flag: "wx" });
  return ok({ queued: true });
});
