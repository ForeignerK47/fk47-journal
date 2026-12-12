const fs = require("node:fs");
const path = require("node:path");
const root = path.resolve(__dirname, "../..");
const source = path.join(root, "apps/web/.next/standalone");
const target = path.join(__dirname, "payload");
if (fs.existsSync(target)) throw new Error("Payload already exists");
fs.cpSync(source, target, { recursive: true, dereference: true });
const app = path.join(target, "apps/web");
if (!fs.existsSync(path.join(app, "server.js"))) throw new Error("Missing standalone server");
fs.cpSync(path.join(root, "apps/web/.next/static"), path.join(app, ".next/static"), { recursive: true });
const publicDir = path.join(root, "apps/web/public");
if (fs.existsSync(publicDir)) fs.cpSync(publicDir, path.join(app, "public"), { recursive: true });
fs.mkdirSync(path.join(target, "runtime"));
fs.copyFileSync(process.execPath, path.join(target, "runtime/node.exe"));
fs.copyFileSync(path.join(path.dirname(process.execPath), "LICENSE"), path.join(target, "runtime/LICENSE"));
fs.copyFileSync(path.join(__dirname, "Start-Prebuilt.cmd"), path.join(target, "Start-Journal.cmd"));
fs.cpSync(path.join(root, "bridges/mt5"), path.join(target, "bridges/mt5"), { recursive: true });
for (const name of ["LICENSE", "TRADEMARKS.md"]) fs.copyFileSync(path.join(root, name), path.join(target, name));
for (const entry of fs.readdirSync(target, { recursive: true })) {
  const full = path.join(target, entry);
  if (fs.lstatSync(full).isSymbolicLink()) throw new Error("Unexpected link: " + entry);
  if (/(^|[\\/])journal\.db(?:[-.]|$)/i.test(entry) || /(^|[\\/])\.env(?:\.|$)/i.test(entry)) throw new Error("Unexpected private file: " + entry);
}
if (fs.existsSync(path.join(app, "data"))) throw new Error("Unexpected data directory");
