import type Database from "better-sqlite3";
import { mkdirSync, existsSync, renameSync, rmSync } from "node:fs";
import { join } from "node:path";

/** SQLite online backup includes committed WAL transactions. Never copy a live DB file. */
export async function dailyBackup(sqlite: Database.Database, dir: string, now = new Date()) {
  const folder = join(dir, "backups");
  mkdirSync(folder, { recursive: true });
  const target = join(folder, "journal-" + now.toISOString().slice(0,10) + ".db");
  if (existsSync(target)) return;
  const temp = target + "." + process.pid + ".tmp";
  try {
    await sqlite.backup(temp);
    if (!existsSync(target)) renameSync(temp, target);
  } finally { rmSync(temp, { force: true }); }
}
