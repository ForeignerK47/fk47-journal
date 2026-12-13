import { drizzle } from "drizzle-orm/better-sqlite3";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { dailyBackup } from "./backup";
import * as schema from "./schema";
import { openJournalDatabase } from "./bootstrap";

export const dataDir = (): string => process.env.JOURNAL_DATA_DIR ?? join(process.cwd(), "data");

const globalForDb = globalThis as unknown as { __journalDb?: ReturnType<typeof createDb> };

const createDb = () => {
  const dir = dataDir();
  mkdirSync(dir, { recursive: true });
  const sqlite = openJournalDatabase(join(dir, "journal.db"));
  if (process.env.JOURNAL_AUTO_BACKUP === "1") {
    let running = false;
    const backup = async () => {
      if (running) return;
      running = true;
      try {
        await dailyBackup(sqlite, dir, new Date(), process.env.JOURNAL_BACKUP_DIR || undefined);
      } catch (error) {
        console.error("Journal backup failed", error);
      } finally {
        running = false;
      }
    };
    void backup();
    setInterval(backup, 60 * 60 * 1000).unref();
  }
  return drizzle(sqlite, { schema });
};

/** Singleton across Next dev hot reloads. */
export const db = globalForDb.__journalDb ?? (globalForDb.__journalDb = createDb());

export * from "./schema";
