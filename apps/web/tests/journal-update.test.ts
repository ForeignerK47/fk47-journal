import { describe, it, expect } from "vitest";
import { newerVersion, stableVersion } from "../src/server/journal-update";
describe("stable updates", () => {
 it("compares numeric versions without downgrading", () => {
  expect(newerVersion("v1.9.0","v1.10.0")).toBe(true);
  expect(newerVersion("v2.0.0","v1.10.0")).toBe(false);
  expect(newerVersion("v1.0.0","v1.0.0")).toBe(false);
  expect(newerVersion("v1.0.0","v2.0.0-beta")).toBe(false);
 });
 it("requires complete stable assets", () => {
  const release = { draft:false, prerelease:false, tag_name:"v1.0.0", assets:[{name:"TradeJournal-CMD.zip"},{name:"TradeJournal-CMD.zip.sha256"}] };
  expect(stableVersion(release)).toBe("v1.0.0");
  expect(()=>stableVersion({...release,draft:true})).toThrow();
  expect(()=>stableVersion({...release,prerelease:true})).toThrow();
  expect(()=>stableVersion({...release,assets:[]})).toThrow();
 });
});
