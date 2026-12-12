import Database from "better-sqlite3";
import { mkdirSync, existsSync, linkSync, rmSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { join } from "node:path";

/** SQLite online backup includes committed WAL transactions. Never copy a live DB file. */
export async function dailyBackup(sqlite: Database.Database, dir: string, now = new Date()) {
  const folder = join(dir, "backups");
  mkdirSync(folder, { recursive: true });
  const target = join(folder, "journal-" + now.toISOString().slice(0,10) + ".db");
  if (existsSync(target)) return;
  const temp = target + "." + randomUUID() + ".tmp";
  try {
    await sqlite.backup(temp);
    const check = new Database(temp, { readonly: true, fileMustExist: true });
    try {
      if (check.pragma("integrity_check", { simple: true }) !== "ok") throw new Error("Backup integrity check failed");
    } finally { check.close(); }
    try { linkSync(temp, target); } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
    }
  } finally { rmSync(temp, { force: true }); }
}
