import Database from "better-sqlite3";
import { mkdirSync, existsSync, linkSync, rmSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { join } from "node:path";

/** SQLite online backup includes committed WAL transactions. Never copy a live DB file. */
export async function dailyBackup(sqlite: Database.Database, dir: string, now = new Date(), backupFolder?: string) {
  const folder = backupFolder ?? join(dir, "backups");
  mkdirSync(folder, { recursive: true });
  const target = join(folder, "journal-" + now.toISOString().slice(0,10) + ".db");
  if (existsSync(target)) return;
  const temp = target + "." + randomUUID() + ".tmp";
  try {
    await sqlite.backup(temp);
    const check = new Database(temp, { fileMustExist: true });
    try {
      if (check.pragma("journal_mode = DELETE", { simple: true }) !== "delete") throw new Error("Backup journal mode conversion failed");
      if (check.pragma("integrity_check", { simple: true }) !== "ok") throw new Error("Backup integrity check failed");
    } finally { check.close(); }
    try { linkSync(temp, target); } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
    }
  } finally {
    for (const suffix of ["", "-wal", "-shm", "-journal"]) rmSync(temp + suffix, { force: true });
  }
}
