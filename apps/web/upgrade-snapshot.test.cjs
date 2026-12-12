const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const Database = require("better-sqlite3");
const { snapshot } = require("./upgrade-snapshot.cjs");
test("upgrade preserves committed WAL, accounts, settings and trades; refuses overwrite", async () => {
 const dir = fs.mkdtempSync(path.join(os.tmpdir(), "journal-upgrade-"));
 const source = path.join(dir, "journal.db"), target = path.join(dir, "copy.db");
 const db = new Database(source);
 try {
  db.pragma("journal_mode = WAL");
  db.pragma("wal_autocheckpoint = 0");
  db.exec("CREATE TABLE accounts(id INTEGER); CREATE TABLE settings(token TEXT); CREATE TABLE trades(pnl REAL); INSERT INTO accounts VALUES(1); INSERT INTO settings VALUES('test-only'); INSERT INTO trades VALUES(248.75)");
  assert.ok(fs.statSync(source + "-wal").size > 0);
  await snapshot(source, target);
  const copy = new Database(target, {readonly:true});
  try {
   assert.equal(copy.pragma("integrity_check",{simple:true}), "ok");
   assert.equal(copy.pragma("journal_mode",{simple:true}), "delete");
   for (const table of ["accounts","settings","trades"]) assert.deepEqual(copy.prepare("SELECT * FROM "+table).all(), db.prepare("SELECT * FROM "+table).all());
  } finally { copy.close(); }
  await assert.rejects(snapshot(source,target), /already exists/);
  db.exec("BEGIN IMMEDIATE");
  try { await assert.rejects(snapshot(source,path.join(dir,"busy.db")), /locked|busy/i); } finally { db.exec("ROLLBACK"); }
  assert.equal(fs.existsSync(path.join(dir,"busy.db")),false);
 } finally { db.close(); fs.rmSync(dir,{recursive:true,force:true}); }
});
