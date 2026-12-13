import { it, expect, vi } from "vitest";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { fmtSyncTime, fmtCount } from "../src/lib/utils";
import { GET } from "../src/app/api/journal-update/route";

it("uses singular labels only for a count of one", () => {
  expect(fmtCount(1, "day")).toBe("1 day");
  expect(fmtCount(1, "trading day")).toBe("1 trading day");
  expect(fmtCount(2, "day")).toBe("2 days");
  expect(fmtCount(1, "closed trade")).toBe("1 closed trade");
  expect(fmtCount(0, "open position")).toBe("0 open positions");
});
it("shows equivalent instants in one local time zone with seconds", () => {
  const iso = "2026-12-13T09:31:18Z";
  expect(fmtSyncTime(iso)).toBe(new Date(iso).toLocaleString(undefined, { timeZoneName: "short" }));
  expect(fmtSyncTime(iso)).toBe(fmtSyncTime("2026-12-13T15:01:18+05:30"));
  expect(fmtSyncTime(null)).toBe("Unavailable");
});
it("identifies local builds offline and gives stable tags priority", async () => {
  const dir = mkdtempSync(join(tmpdir(), "build-label-"));
  vi.stubEnv("JOURNAL_INSTALL_ROOT", dir);
  const fetcher = vi.fn();
  vi.stubGlobal("fetch", fetcher);
  const read = async () =>
    (await GET(new Request("http://localhost/api/journal-update?local=1"))).json();
  try {
    expect(await read()).toEqual({ label: "Unversioned installation" });
    const file = join(dir, "JOURNAL_REVISION");
    writeFileSync(file, "unexpected content");
    expect(await read()).toEqual({ label: "Unversioned installation" });
    writeFileSync(file, "a".repeat(40) + "\n");
    expect(await read()).toEqual({ label: "Development build (aaaaaaa)" });
    writeFileSync(join(dir, "JOURNAL_VERSION"), "v1.0.1\n");
    expect(await read()).toEqual({ label: "v1.0.1" });
    expect(fetcher).not.toHaveBeenCalled();
  } finally {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    rmSync(dir, { recursive: true, force: true });
  }
});
