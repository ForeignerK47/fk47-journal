import { it, expect } from "vitest";
import Database from "better-sqlite3";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { BOOTSTRAP_SQL, openJournalDatabase, foreignExecution } from "../src/db/bootstrap";
it("indexes legacy rows on repeated startup without rewriting metadata or hashes", () => {
  const dir = mkdtempSync(join(tmpdir(), "journal-index-"));
  const file = join(dir, "journal.db");
  let db = new Database(file);
  try {
    // Seed the fixture in one disk commit. Both startup migrations run independently below.
    db.transaction(() => {
      db.exec(BOOTSTRAP_SQL);
      const insert = db.prepare(
        "INSERT INTO executions(id,account_id,symbol,side,quantity,price,executed_at,source,import_metadata_json,content_hash,created_at) VALUES(?, 'legacy','TEST','buy',1,1,'2026-01-01','sync',?,?,'2026-01-01')",
      );
      for (const [i, value] of [null, "malformed", "{}", '{"group":"mt5-ea:1"}'].entries())
        insert.run(String(i), value, String(i));
    })();
    const rows = db.prepare("SELECT * FROM executions ORDER BY id").all();
    for (let i = 0; i < 2; i++) {
      db.close();
      db = openJournalDatabase(file);
      expect(db.prepare("SELECT * FROM executions ORDER BY id").all()).toEqual(rows);
      expect(
        db
          .prepare(
            `SELECT id FROM executions WHERE account_id='legacy' AND (${foreignExecution}) ORDER BY id`,
          )
          .pluck()
          .all(),
      ).toEqual(["0", "1", "2"]);
      expect(db.pragma("integrity_check", { simple: true })).toBe("ok");
    }
  } finally {
    if (db.open) db.close();
    rmSync(dir, { recursive: true, force: true });
  }
});
