import { expect, it } from "vitest";
import Database from "better-sqlite3";
import { mkdtempSync, rmSync, readdirSync, copyFileSync } from "node:fs";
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
  expect(readdirSync(join(dir,"backups"))).toEqual(["journal-2026-01-01.db"]);
  db.exec("INSERT INTO sample VALUES (99)");
  await dailyBackup(db,dir,day);
  const restored=join(dir,"restored.db");
  copyFileSync(join(dir,"backups","journal-2026-01-01.db"),restored);
  const copy=new Database(restored,{readonly:true,fileMustExist:true});
  try {expect(copy.pragma("journal_mode",{simple:true})).toBe("delete");expect(copy.pragma("integrity_check",{simple:true})).toBe("ok");expect(copy.prepare("SELECT value FROM sample").all()).toEqual([{value:42}]);} finally {copy.close();}
 } finally {db.close();rmSync(dir,{recursive:true,force:true});}
});

it("publishes one complete backup during concurrent requests", async () => {
 const dir=mkdtempSync(join(tmpdir(),"journal-backup-race-"));
 const db=new Database(join(dir,"journal.db"));
 try {
  db.pragma("journal_mode = WAL");
  db.exec("CREATE TABLE sample (value INTEGER); INSERT INTO sample VALUES (42)");
  const day=new Date("2026-01-02T00:00:00Z");
  await Promise.all([dailyBackup(db,dir,day),dailyBackup(db,dir,day)]);
  expect(readdirSync(join(dir,"backups"))).toEqual(["journal-2026-01-02.db"]);
  const copy=new Database(join(dir,"backups","journal-2026-01-02.db"),{readonly:true});
  try {expect(copy.pragma("integrity_check",{simple:true})).toBe("ok");expect(copy.prepare("SELECT value FROM sample").all()).toEqual([{value:42}]);} finally {copy.close();}
 } finally {db.close();rmSync(dir,{recursive:true,force:true});}
});

it("writes a verified backup to an explicitly configured external directory", async () => {
 const dir=mkdtempSync(join(tmpdir(),"journal-external-"));
 const db=new Database(join(dir,"journal.db"));
 try {
  db.exec("CREATE TABLE sample(value INTEGER); INSERT INTO sample VALUES(42)");
  const external=join(dir,"external");
  await dailyBackup(db,dir,new Date("2026-01-03T00:00:00Z"),external);
  expect(readdirSync(external)).toEqual(["journal-2026-01-03.db"]);
  const copy=new Database(join(external,"journal-2026-01-03.db"),{readonly:true});
  try {expect(copy.prepare("SELECT value FROM sample").get()).toEqual({value:42});} finally {copy.close();}
 } finally {db.close();rmSync(dir,{recursive:true,force:true});}
});
