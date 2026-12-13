const { spawn, spawnSync } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const root = __dirname;
function launch() {
  let temp;
  try {
    temp = fs.mkdtempSync(path.join(os.tmpdir(), "journal-lab-update-"));
  } catch {
    console.warn("Updates unavailable. Check temporary folder permissions.");
  }
  const marker = temp ? path.join(temp, "request") : undefined;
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
  let warned = false;
  const timer =
    marker &&
    setInterval(() => {
      let value;
      try {
        value = fs.readFileSync(marker, "utf8");
      } catch (error) {
        if (error.code !== "ENOENT" && !warned) {
          console.warn("Update request unavailable. Retrying.");
          warned = true;
        }
        return;
      }
      if (!/^v(0|[1-9]\d{0,5})\.(0|[1-9]\d{0,5})\.(0|[1-9]\d{0,5})$/.test(value)) return;
      if (child.kill()) {
        revision = value;
        clearInterval(timer);
      }
    }, 2000);
  child.on("error", () => console.error("Journal process error. Check the installation."));
  child.on("close", (code) => {
    clearInterval(timer);
    if (temp)
      try {
        fs.rmSync(temp, { recursive: true, force: true });
      } catch {
        console.warn("Could not clean the temporary update folder.");
      }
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
      { cwd: root, stdio: "inherit", env: { ...process.env, JOURNAL_AUTO_BACKUP: "0" } },
    );
    if (result.status !== 0) {
      console.error("Update failed. Restarting the original journal.");
      launch();
    }
  });
}
launch();
