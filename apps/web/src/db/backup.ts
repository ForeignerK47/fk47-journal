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
  } finally {
    for (const suffix of ["", "-wal", "-shm", "-journal"]) rmSync(temp + suffix, { force: true });
  }
}
