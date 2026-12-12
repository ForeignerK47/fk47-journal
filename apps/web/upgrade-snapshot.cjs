// Consistent upgrade snapshot, including committed WAL frames. Never remove source sidecars.
const Database = require("better-sqlite3");
const fs = require("node:fs");
const path = require("node:path");
async function snapshot(source, target) {
  if (fs.existsSync(target)) throw new Error("Destination database already exists");
  const db = new Database(source, { fileMustExist: true, timeout: 1000 });
  let created = false;
  try {
    db.exec("BEGIN IMMEDIATE");
    const reader = new Database(source, { readonly: true, fileMustExist: true });
    try {
      if (reader.pragma("integrity_check", { simple: true }) !== "ok") throw new Error("Source integrity check failed");
      created = true;
      await reader.backup(target);
      const copy = new Database(target, { fileMustExist: true });
      try {
        if (copy.pragma("journal_mode = DELETE", { simple: true }) !== "delete") throw new Error("Snapshot normalization failed");
        if (copy.pragma("integrity_check", { simple: true }) !== "ok") throw new Error("Snapshot integrity check failed");
      } finally { copy.close(); }
    } finally { reader.close(); }
  } catch (error) {
    if (created) for (const suffix of ["", "-wal", "-shm", "-journal"]) fs.rmSync(target + suffix, { force: true });
    throw error;
  } finally { db.close(); }
}
module.exports = { snapshot };
if (require.main === module) {
  const [source, target] = process.argv.slice(2);
  if (!source || !target || path.resolve(source) === path.resolve(target)) process.exitCode = 1;
  else snapshot(source, target).catch(error => { console.error(error); process.exitCode = 1; });
}
