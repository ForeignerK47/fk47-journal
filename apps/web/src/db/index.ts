import { drizzle } from "drizzle-orm/better-sqlite3";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { runBackup, type BackupStatus } from "./backup";
import * as schema from "./schema";
import { openJournalDatabase } from "./bootstrap";

export const dataDir = (): string => process.env.JOURNAL_DATA_DIR ?? join(process.cwd(), "data");

const globalForDb = globalThis as unknown as {
  __journalBackup?: BackupStatus;
  __journalDb?: ReturnType<typeof createDb>;
};

export const backupStatus = (globalForDb.__journalBackup ??= {
  state: process.env.JOURNAL_AUTO_BACKUP === "1" ? "pending" : "disabled",
} as BackupStatus);

const createDb = () => {
  const dir = dataDir();
  mkdirSync(dir, { recursive: true });
  const sqlite = openJournalDatabase(join(dir, "journal.db"));
  if (process.env.JOURNAL_AUTO_BACKUP === "1") {
    const backup = async () => {
      await runBackup(backupStatus, sqlite, dir, process.env.JOURNAL_BACKUP_DIR || undefined);
      const minutes = backupStatus.state === "failed" ? 5 : 60;
      setTimeout(backup, minutes * 60000).unref();
    };
    void backup();
  }
  return drizzle(sqlite, { schema });
};

/** Singleton across Next dev hot reloads. */
export const db = globalForDb.__journalDb ?? (globalForDb.__journalDb = createDb());

export * from "./schema";
