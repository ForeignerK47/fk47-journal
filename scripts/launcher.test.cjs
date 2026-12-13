const { test } = require("node:test");
const assert = require("node:assert/strict");
const { EventEmitter } = require("node:events");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const script = fs.readFileSync(path.join(__dirname, "../Journal-Launcher.cjs"), "utf8");
function simulate(status, failTemp = false) {
  const children = [];
  let marker,
    updates = 0,
    poll;
  const modules = {
    "node:fs": {
      mkdtempSync() {
        if (failTemp) throw Error();
        return "temp" + children.length;
      },
      readFileSync() {
        if (marker === undefined) throw Object.assign(Error(), { code: "EACCES" });
        return marker;
      },
      rmSync() {
        throw Error("busy");
      },
    },
    "node:child_process": {
      spawn(_, args, opts) {
        const child = Object.assign(new EventEmitter(), {
          env: opts.env,
          kill() {
            this.killed = true;
            return true;
          },
        });
        children.push(child);
        return child;
      },
      spawnSync(_, args, opts) {
        updates++;
        assert.equal(opts.env.JOURNAL_AUTO_BACKUP, "0");
        return { status };
      },
    },
  };
  vm.runInNewContext(script, {
    require: Object.assign((name) => modules[name] ?? require(name), { resolve: () => "next" }),
    __dirname,
    process: { env: { JOURNAL_AUTO_BACKUP: "1" } },
    console: { warn() {}, error() {} },
    setInterval(fn) {
      poll = fn;
      return 1;
    },
    clearInterval() {},
  });
  if (failTemp) {
    assert.equal(children[0].env.JOURNAL_UPDATE_REQUEST, undefined);
    assert.equal(poll, undefined);
    return;
  }
  poll();
  marker = "invalid";
  poll();
  assert.ok(!children[0].killed);
  marker = "v1.0.2";
  poll();
  assert.ok(children[0].killed);
  children[0].emit("close", null);
  assert.equal(updates, 1);
  assert.equal(children.length, status === 0 ? 1 : 2);
  if (status !== 0)
    assert.notEqual(children[1].env.JOURNAL_UPDATE_REQUEST, children[0].env.JOURNAL_UPDATE_REQUEST);
}
test("marker and cleanup errors do not crash the journal, failed updates restart with a fresh marker", () =>
  simulate(1));
test("successful handoff never restarts the original", () => simulate(0));
test("unavailable temp directory disables only updates", () => simulate(null, true));
