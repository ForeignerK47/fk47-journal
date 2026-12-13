import { readdir } from "node:fs/promises";
import { basename } from "node:path";
import Database from "better-sqlite3";
import { mkdirSync, existsSync, linkSync, rmSync, realpathSync, renameSync } from "node:fs";
import { randomUUID, createHash } from "node:crypto";
import { join } from "node:path";

/** SQLite online backup includes committed WAL transactions. Never copy a live DB file. */
export async function dailyBackup(
  sqlite: Database.Database,
  dir: string,
  now = new Date(),
  backupFolder?: string,
) {
  const identity = backupFolder
    ? createHash("sha256").update(realpathSync(dir)).digest("hex")
    : undefined;
  const folder = backupFolder && identity ? join(backupFolder, identity) : join(dir, "backups");
  mkdirSync(folder, { recursive: true });
  const target = join(folder, "journal-" + now.toISOString().slice(0, 10) + ".db");
  const latest = join(folder, "journal-latest.db");
  const temp = target + "." + randomUUID() + ".tmp";
  try {
    await sqlite.backup(temp);
    const check = new Database(temp, { fileMustExist: true });
    try {
      if (check.pragma("journal_mode = DELETE", { simple: true }) !== "delete")
        throw new Error("Backup journal mode conversion failed");
      if (check.pragma("integrity_check", { simple: true }) !== "ok")
        throw new Error("Backup integrity check failed");
    } finally {
      check.close();
    }
    try {
      if (!existsSync(target)) linkSync(temp, target);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
    }
    // Publish only a verified snapshot; never remove the previous latest first.
    renameSync(temp, latest);
    return folder;
  } finally {
    for (const suffix of ["", "-wal", "-shm", "-journal"]) rmSync(temp + suffix, { force: true });
  }
}

export type BackupStatus = {
  state: "disabled" | "pending" | "failed" | "verified";
  lastVerified?: string;
  dailyCopies?: number;
  otherFolders?: number;
};

export async function runBackup(
  status: BackupStatus,
  sqlite: Database.Database,
  dir: string,
  external?: string,
) {
  try {
    const folder = await dailyBackup(sqlite, dir, new Date(), external);
    status.state = "verified";
    status.lastVerified = new Date().toISOString();
    delete status.dailyCopies;
    delete status.otherFolders;
    try {
      status.dailyCopies = (await readdir(folder)).filter((name) =>
        /^journal-\d{4}-\d\d-\d\d\.db$/.test(name),
      ).length;
      status.otherFolders = external
        ? (await readdir(external, { withFileTypes: true })).filter(
            (entry) =>
              entry.isDirectory() &&
              /^[0-9a-f]{64}$/.test(entry.name) &&
              entry.name !== basename(folder),
          ).length
        : 0;
    } catch {
      // A write-only destination can still contain a verified snapshot.
    }
  } catch (error) {
    status.state = "failed";
    console.error(
      "Journal backup failed",
      (error as NodeJS.ErrnoException).code ?? "verification error",
    );
  }
}
