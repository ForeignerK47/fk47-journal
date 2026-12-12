process.on("uncaughtException", error => { console.error(error.stack || error); process.exitCode = 1; });
const fs = require("node:fs");
const path = require("node:path");
const root = path.resolve(__dirname, "../..");
const source = path.join(root, "apps/web/.next/standalone");
const target = path.join(__dirname, "payload");
if (fs.existsSync(target)) throw new Error("Payload already exists");
// Copy only ordinary files, resolving junctions explicitly rather than preserving them.
function copyTree(src, dst, ancestors = new Set()) {
  let real;
  try {
    real = fs.realpathSync(src);
  } catch (error) {
    // Next standalone can contain inaccessible Windows junctions. Resolve
    // the corresponding dependency from the original build tree instead.
    const relative = path.relative(source, src);
    if (relative.startsWith("..") || path.isAbsolute(relative) ||
        !relative.split(path.sep).includes("node_modules")) throw error;
    const original = path.join(root, relative);
    console.log("Recovering traced dependency:", relative);
    real = fs.realpathSync(original);
    if (!real.startsWith(root + path.sep)) throw new Error("Dependency outside build tree: " + real);
  }
  const stat = fs.statSync(real);
  if (!stat.isDirectory()) {
    if (!stat.isFile()) throw new Error("Unsupported runtime entry: " + src);
    fs.copyFileSync(real, dst);
    return;
  }
  if (ancestors.has(real)) throw new Error("Runtime directory cycle: " + src);
  const next = new Set(ancestors).add(real);
  fs.mkdirSync(dst, { recursive: true });
  for (const name of fs.readdirSync(real)) copyTree(path.join(real, name), path.join(dst, name), next);
}
console.log("Copying standalone runtime:", source);
copyTree(source, target);
console.log("Standalone runtime copied");
// Include the complete installed dependency trees, not only Next's traced
// subset. Preserve their original resolution hierarchy and native binaries.
for (const rel of ["node_modules", "apps/web/node_modules", "packages/core/node_modules", "packages/importers/node_modules"]) {
  const original = path.join(root, rel);
  if (fs.existsSync(original)) {
    console.log("Completing dependency tree:", rel);
    copyTree(original, path.join(target, rel));
  }
}
// Fail before compiling an installer if Next's startup dependencies cannot resolve.
const { createRequire } = require("node:module");
const appRequire = createRequire(path.join(target, "apps/web/server.js"));
const nextRequire = createRequire(appRequire.resolve("next/package.json"));
for (const name of ["styled-jsx/package.json", "react/package.json", "react-dom/package.json"]) {
  const resolved = nextRequire.resolve(name);
  if (!resolved.startsWith(target + path.sep)) throw new Error("Dependency escaped payload: " + resolved);
}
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
