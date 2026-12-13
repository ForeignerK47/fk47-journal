import { it, expect, vi, afterAll } from "vitest";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const dir = mkdtempSync(join(tmpdir(), "journal-errors-"));
vi.stubEnv("JOURNAL_DATA_DIR", dir);
vi.mock("../src/server/sync", () => ({
  syncAccount: async () => {
    throw new Error("private upstream details");
  },
}));
const { db, accounts } = await import("../src/db");
afterAll(() => {
  db.$client.close();
  vi.unstubAllEnvs();
  rmSync(dir, { recursive: true, force: true });
});
const request = (body: unknown) =>
  new Request("http://localhost", { method: "POST", body: JSON.stringify(body) });
it("rolls back failed connections without echoing broker errors", async () => {
  const { POST } = await import("../src/app/api/accounts/route");
  const res = await POST(request({ kind: "sync", name: "Test", broker: "test", credentials: {} }));
  expect(res.status).toBe(502);
  expect(await res.text()).not.toContain("private upstream");
  expect(db.select().from(accounts).all()).toHaveLength(0);
});
it("keeps CSV validation actionable and masks database failures", async () => {
  const { POST } = await import("../src/app/api/market-data/csv/route");
  const input = {
    name: "test",
    symbol: "ES",
    resolution: "1m",
    currency: "USD",
    priceBasis: "raw",
    action: "import",
    content: "",
  };
  const invalid = await POST(request(input));
  expect(invalid.status).toBe(400);
  expect(await invalid.text()).toContain("candle rows");
  const csv = await import("../src/server/market-data/csv");
  vi.spyOn(csv, "importCsvDataset").mockImplementationOnce(() => {
    throw new Error("database path");
  });
  const res = await POST(request(input));
  expect(res.status).toBe(500);
  expect(await res.json()).toEqual({ error: "Internal server error" });
});
