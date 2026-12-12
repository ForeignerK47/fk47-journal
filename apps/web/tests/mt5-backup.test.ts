import { expect, it } from "vitest";
import Database from "better-sqlite3";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { dailyBackup } from "../src/db/backup";
it("backs up committed WAL data without replacing the daily copy", async () => {
 const dir=mkdtempSync(join(tmpdir(),"journal-backup-"));
 const db=new Database(join(dir,"journal.db"));
 try {
  db.pragma("journal_mode = WAL");
  db.exec("CREATE TABLE sample (value INTEGER); INSERT INTO sample VALUES (42)");
  const day=new Date("2026-01-01T00:00:00Z");
  await dailyBackup(db,dir,day);
  db.exec("INSERT INTO sample VALUES (99)");
  await dailyBackup(db,dir,day);
  const copy=new Database(join(dir,"backups","journal-2026-01-01.db"),{readonly:true});
  try {expect(copy.prepare("SELECT value FROM sample").all()).toEqual([{value:42}]);} finally {copy.close();}
 } finally {db.close();rmSync(dir,{recursive:true,force:true});}
});

it("publishes one complete backup during concurrent requests", async () => {
 const dir=mkdtempSync(join(tmpdir(),"journal-backup-race-"));
 const db=new Database(join(dir,"journal.db"));
 try {
  db.exec("CREATE TABLE sample (value INTEGER); INSERT INTO sample VALUES (42)");
  const day=new Date("2026-01-02T00:00:00Z");
  await Promise.all([dailyBackup(db,dir,day),dailyBackup(db,dir,day)]);
  const copy=new Database(join(dir,"backups","journal-2026-01-02.db"),{readonly:true});
  try {expect(copy.pragma("integrity_check",{simple:true})).toBe("ok");expect(copy.prepare("SELECT value FROM sample").all()).toEqual([{value:42}]);} finally {copy.close();}
 } finally {db.close();rmSync(dir,{recursive:true,force:true});}
});
