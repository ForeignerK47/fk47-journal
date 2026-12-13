const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const Database = require("better-sqlite3");
const { snapshot } = require("./upgrade-snapshot.cjs");
test("upgrade preserves committed WAL, accounts, settings and trades; refuses overwrite", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "journal-upgrade-"));
  const source = path.join(dir, "journal.db"),
    target = path.join(dir, "copy.db");
  const db = new Database(source);
  try {
    db.pragma("journal_mode = WAL");
    db.pragma("wal_autocheckpoint = 0");
    db.exec(
      "CREATE TABLE accounts(id INTEGER); CREATE TABLE settings(token TEXT); CREATE TABLE trades(pnl REAL); INSERT INTO accounts VALUES(1); INSERT INTO settings VALUES('test-only'); INSERT INTO trades VALUES(248.75)",
    );
    assert.ok(fs.statSync(source + "-wal").size > 0);
    await snapshot(source, target);
    const copy = new Database(target, { readonly: true });
    try {
      assert.equal(copy.pragma("integrity_check", { simple: true }), "ok");
      assert.equal(copy.pragma("journal_mode", { simple: true }), "delete");
      for (const table of ["accounts", "settings", "trades"])
        assert.deepEqual(
          copy.prepare("SELECT * FROM " + table).all(),
          db.prepare("SELECT * FROM " + table).all(),
        );
    } finally {
      copy.close();
    }
    await assert.rejects(snapshot(source, target), /already exists/);
    db.exec("BEGIN IMMEDIATE");
    try {
      await assert.rejects(snapshot(source, path.join(dir, "busy.db")), /locked|busy/i);
    } finally {
      db.exec("ROLLBACK");
    }
    assert.equal(fs.existsSync(path.join(dir, "busy.db")), false);
  } finally {
    db.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("migration copies ancillary files without copying live SQLite sidecars", async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "journal-migrate-"));
  const a = path.join(root, "old"),
    b = path.join(root, "new");
  fs.mkdirSync(a);
  fs.mkdirSync(b);
  const source = path.join(a, "journal.db"),
    target = path.join(b, "journal.db");
  const db = new Database(source);
  try {
    db.pragma("journal_mode = WAL");
    db.exec("CREATE TABLE sample(id INTEGER); INSERT INTO sample VALUES(1)");
    fs.mkdirSync(path.join(a, "attachments"));
    fs.writeFileSync(path.join(a, "attachments", "sample.txt"), "sample");
    await snapshot(source, target, true);
    assert.equal(fs.readFileSync(path.join(b, "attachments", "sample.txt"), "utf8"), "sample");
    assert.equal(fs.existsSync(target + "-wal"), false);
    assert.equal(fs.existsSync(target + "-shm"), false);
    assert.equal(fs.existsSync(source + "-wal"), true);
  } finally {
    db.close();
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("only one competing upgrade can publish a destination", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "journal-compete-"));
  const target = path.join(dir, "target.db");
  try {
    const sources = ["a", "b"].map((name, i) => {
      const source = path.join(dir, name);
      const db = new Database(source);
      db.exec("CREATE TABLE sample(value INTEGER); INSERT INTO sample VALUES(" + i + ")");
      db.close();
      return source;
    });
    const results = await Promise.allSettled(sources.map((source) => snapshot(source, target)));
    assert.equal(results.filter((r) => r.status === "fulfilled").length, 1);
    const copy = new Database(target, { readonly: true });
    try {
      assert.equal(
        copy.prepare("SELECT value FROM sample").pluck().get(),
        results.findIndex((r) => r.status === "fulfilled"),
      );
    } finally {
      copy.close();
    }
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
