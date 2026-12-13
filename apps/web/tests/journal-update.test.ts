import { describe, it, expect, vi } from "vitest";
import { newerVersion, stableVersion } from "../src/server/journal-update";
describe("stable updates", () => {
  it("compares numeric versions without downgrading", () => {
    expect(newerVersion("v1.9.0", "v1.10.0")).toBe(true);
    expect(newerVersion("v2.0.0", "v1.10.0")).toBe(false);
    expect(newerVersion("v1.0.0", "v1.0.0")).toBe(false);
    expect(newerVersion("v1.0.0", "v2.0.0-beta")).toBe(false);
  });
  it("requires complete stable assets", () => {
    const release = {
      draft: false,
      prerelease: false,
      tag_name: "v1.0.0",
      assets: [{ name: "The-Journal-Lab.zip" }, { name: "The-Journal-Lab.zip.sha256" }],
    };
    expect(stableVersion(release)).toBe("v1.0.0");
    expect(() => stableVersion({ ...release, draft: true })).toThrow();
    expect(() => stableVersion({ ...release, prerelease: true })).toThrow();
    expect(() => stableVersion({ ...release, assets: [] })).toThrow();
  });
});

it("coalesces simultaneous checks and caches a successful release", async () => {
  vi.resetModules();
  const mock = vi.fn(
    async () =>
      new Response(
        JSON.stringify({
          draft: false,
          prerelease: false,
          tag_name: "v1.2.0",
          assets: [{ name: "The-Journal-Lab.zip" }, { name: "The-Journal-Lab.zip.sha256" }],
        }),
      ),
  );
  vi.stubGlobal("fetch", mock);
  try {
    const { latestRevision } = await import("../src/server/journal-update");
    expect(await Promise.all([latestRevision(), latestRevision()])).toEqual(["v1.2.0", "v1.2.0"]);
    expect(await latestRevision()).toBe("v1.2.0");
    expect(mock).toHaveBeenCalledTimes(1);
  } finally {
    vi.unstubAllGlobals();
  }
});
it("backs off repeated rate-limited checks", async () => {
  vi.resetModules();
  const mock = vi.fn(
    async () => new Response("", { status: 403, headers: { "x-ratelimit-remaining": "0" } }),
  );
  vi.stubGlobal("fetch", mock);
  try {
    const { latestRevision } = await import("../src/server/journal-update");
    await expect(latestRevision()).rejects.toThrow("rate limit");
    await expect(latestRevision()).rejects.toThrow("rate limit");
    expect(mock).toHaveBeenCalledTimes(1);
  } finally {
    vi.unstubAllGlobals();
  }
});

it("rejects ambiguous assets before stopping the server", () => {
  const zip = { name: "The-Journal-Lab.zip" };
  expect(() =>
    stableVersion({
      draft: false,
      prerelease: false,
      tag_name: "v1.0.2",
      assets: [zip, zip, { name: zip.name + ".sha256" }],
    }),
  ).toThrow();
});
it("shows safe GitHub status messages without returning a response body", async () => {
  vi.resetModules();
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => new Response("private upstream error", { status: 429 })),
  );
  try {
    const { GET } = await import("../src/app/api/journal-update/route");
    const res = await GET(new Request("http://localhost/api/journal-update"));
    expect(res.status).toBe(502);
    expect(await res.json()).toEqual({ error: "GitHub API rate limit reached. Try again later." });
  } finally {
    vi.unstubAllGlobals();
  }
});
