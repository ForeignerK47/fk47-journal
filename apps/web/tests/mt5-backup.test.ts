import { expect, it, vi } from "vitest";
import Database from "better-sqlite3";
import { mkdtempSync, rmSync, readdirSync, copyFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { dailyBackup } from "../src/db/backup";

// Windows installer runs can take over five seconds for SQLite backup and verification.
if (process.platform === "win32") vi.setConfig({ testTimeout: 30000 });

it("backs up committed WAL data without replacing the daily copy", async () => {
  const dir = mkdtempSync(join(tmpdir(), "journal-backup-"));
  const db = new Database(join(dir, "journal.db"));
  try {
    db.pragma("journal_mode = WAL");
    db.exec("CREATE TABLE sample (value INTEGER); INSERT INTO sample VALUES (42)");
    const day = new Date("2026-01-01T00:00:00Z");
    await dailyBackup(db, dir, day);
    expect(readdirSync(join(dir, "backups")).sort()).toEqual([
      "journal-2026-01-01.db",
      "journal-latest.db",
    ]);
    db.exec("INSERT INTO sample VALUES (99)");
    await dailyBackup(db, dir, day);
    const latest = new Database(join(dir, "backups", "journal-latest.db"), {
      readonly: true,
      fileMustExist: true,
    });
    try {
      expect(latest.pragma("integrity_check", { simple: true })).toBe("ok");
      expect(latest.prepare("SELECT value FROM sample").all()).toEqual([
        { value: 42 },
        { value: 99 },
      ]);
    } finally {
      latest.close();
    }
    const restored = join(dir, "restored.db");
    copyFileSync(join(dir, "backups", "journal-2026-01-01.db"), restored);
    const copy = new Database(restored, { readonly: true, fileMustExist: true });
    try {
      expect(copy.pragma("journal_mode", { simple: true })).toBe("delete");
      expect(copy.pragma("integrity_check", { simple: true })).toBe("ok");
      expect(copy.prepare("SELECT value FROM sample").all()).toEqual([{ value: 42 }]);
    } finally {
      copy.close();
    }
  } finally {
    db.close();
    rmSync(dir, { recursive: true, force: true });
  }
});

it("publishes one complete backup during concurrent requests", async () => {
  const dir = mkdtempSync(join(tmpdir(), "journal-backup-race-"));
  const db = new Database(join(dir, "journal.db"));
  try {
    db.pragma("journal_mode = WAL");
    db.exec("CREATE TABLE sample (value INTEGER); INSERT INTO sample VALUES (42)");
    const day = new Date("2026-01-02T00:00:00Z");
    await Promise.all([dailyBackup(db, dir, day), dailyBackup(db, dir, day)]);
    expect(readdirSync(join(dir, "backups")).sort()).toEqual([
      "journal-2026-01-02.db",
      "journal-latest.db",
    ]);
    const copy = new Database(join(dir, "backups", "journal-2026-01-02.db"), { readonly: true });
    try {
      expect(copy.pragma("integrity_check", { simple: true })).toBe("ok");
      expect(copy.prepare("SELECT value FROM sample").all()).toEqual([{ value: 42 }]);
    } finally {
      copy.close();
    }
  } finally {
    db.close();
    rmSync(dir, { recursive: true, force: true });
  }
});

it("writes a verified backup to an explicitly configured external directory", async () => {
  const dir = mkdtempSync(join(tmpdir(), "journal-external-"));
  const db = new Database(join(dir, "journal.db"));
  try {
    db.exec("CREATE TABLE sample(value INTEGER); INSERT INTO sample VALUES(42)");
    const external = join(dir, "external");
    await dailyBackup(db, dir, new Date("2026-01-03T00:00:00Z"), external);
    expect(readdirSync(external)).toHaveLength(1);
    const folder = join(external, readdirSync(external)[0]!);
    expect(readdirSync(folder).sort()).toEqual(["journal-2026-01-03.db", "journal-latest.db"]);
    const copy = new Database(join(folder, "journal-2026-01-03.db"), { readonly: true });
    try {
      expect(copy.prepare("SELECT value FROM sample").get()).toEqual({ value: 42 });
    } finally {
      copy.close();
    }
  } finally {
    db.close();
    rmSync(dir, { recursive: true, force: true });
  }
});

it("isolates two installations sharing an external backup root", async () => {
  const dir = mkdtempSync(join(tmpdir(), "journal-collision-"));
  const a = join(dir, "a"),
    b = join(dir, "b"),
    external = join(dir, "external");
  const { mkdirSync } = await import("node:fs");
  mkdirSync(a);
  mkdirSync(b);
  const first = new Database(join(a, "journal.db")),
    second = new Database(join(b, "journal.db"));
  try {
    first.exec("CREATE TABLE sample(value INTEGER); INSERT INTO sample VALUES(1)");
    second.exec("CREATE TABLE sample(value INTEGER); INSERT INTO sample VALUES(2)");
    const day = new Date("2026-01-04T00:00:00Z");
    await Promise.all([
      dailyBackup(first, a, day, external),
      dailyBackup(second, b, day, external),
    ]);
    const values = readdirSync(external).map((folder) => {
      const copy = new Database(join(external, folder, "journal-2026-01-04.db"), {
        readonly: true,
      });
      try {
        return copy.prepare("SELECT value FROM sample").pluck().get();
      } finally {
        copy.close();
      }
    });
    expect(values.sort()).toEqual([1, 2]);
  } finally {
    first.close();
    second.close();
    rmSync(dir, { recursive: true, force: true });
  }
});

it("reports failure, recovers and counts other installations without pruning them", async () => {
  const { runBackup } = await import("../src/db/backup");
  const { mkdirSync, writeFileSync, readFileSync } = await import("node:fs");
  const dir = mkdtempSync(join(tmpdir(), "backup-health-"));
  const db = new Database(join(dir, "journal.db"));
  try {
    db.exec("CREATE TABLE sample(value INTEGER)");
    const state: import("../src/db/backup").BackupStatus = { state: "pending" };
    await runBackup(state, db, dir, join(dir, "journal.db"));
    expect(state.state).toBe("failed");
    const external = join(dir, "external");
    const old = join(external, "a".repeat(64));
    mkdirSync(old, { recursive: true });
    const file = join(old, "journal-2001-01-01.db");
    writeFileSync(file, "preserve");
    await runBackup(state, db, dir, external);
    expect(state).toMatchObject({ state: "verified", otherFolders: 1, dailyCopies: 1 });
    expect(readFileSync(file, "utf8")).toBe("preserve");
    const last = state.lastVerified;
    await runBackup(state, db, dir, join(dir, "journal.db"));
    expect(state).toMatchObject({ state: "failed", lastVerified: last });
  } finally {
    db.close();
    rmSync(dir, { recursive: true, force: true });
  }
});
