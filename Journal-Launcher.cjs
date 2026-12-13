const { spawn, spawnSync } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const root = __dirname;
const temp = fs.mkdtempSync(path.join(os.tmpdir(), "journal-lab-update-"));
const marker = path.join(temp, "request");
const child = spawn(
  process.execPath,
  [
    require.resolve("next/dist/bin/next", { paths: [path.join(root, "apps/web")] }),
    "start",
    "--hostname",
    "127.0.0.1",
    "--port",
    "3000",
  ],
  {
    cwd: path.join(root, "apps/web"),
    stdio: "inherit",
    env: { ...process.env, JOURNAL_INSTALL_ROOT: root, JOURNAL_UPDATE_REQUEST: marker },
  },
);
let revision;
const timer = setInterval(() => {
  if (!fs.existsSync(marker)) return;
  const value = fs.readFileSync(marker, "utf8");
  if (!/^v(0|[1-9]\d{0,5})\.(0|[1-9]\d{0,5})\.(0|[1-9]\d{0,5})$/.test(value)) return;
  revision = value;
  clearInterval(timer);
  child.kill();
}, 2000);
child.on("error", (error) => {
  console.error(error);
  clearInterval(timer);
  fs.rmSync(temp, { recursive: true, force: true });
  process.exitCode = 1;
});
child.on("exit", (code) => {
  clearInterval(timer);
  fs.rmSync(temp, { recursive: true, force: true });
  if (!revision) {
    process.exitCode = code || 0;
    return;
  }
  const result = spawnSync(
    "powershell.exe",
    [
      "-NoProfile",
      "-ExecutionPolicy",
      "RemoteSigned",
      "-Command",
      "$ErrorActionPreference='Stop'; Unblock-File -LiteralPath './Update-Journal.ps1'; & './Update-Journal.ps1' -ExpectedRevision " +
        revision +
        " -StartAfter",
    ],
    { cwd: root, stdio: "inherit" },
  );
  if (result.status !== 0)
    console.error("Update failed. Restart the original installation using Start-Journal.cmd.");
  process.exitCode = result.status ?? 1;
});
