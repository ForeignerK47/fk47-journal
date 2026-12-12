# Windows installer (preview)

The Windows installer workflow builds a per-user Inno Setup executable from tracked source and publishes it with SHA256SUMS.txt as a workflow artifact. It is unsigned; Windows may display a publisher or SmartScreen warning. Verify the download against the checksum from the trusted workflow. Do not disable Windows security globally.

Choose a new folder. The installer refuses existing folders, including previous installations. Optional desktop and Start Menu shortcuts launch the journal. The final setup option runs Install-Journal.cmd, which detects Node.js, installs dependencies, runs tests and builds the app. Internet access is required. Node.js 22 or newer must already be installed; setup does not invoke an elevated Node installer. The journal installer itself does not require elevation. Dependencies use package copying rather than hardlink imports, without forcing downloads for other platforms. Developer Mode is not intended to be required; verify on a standard Windows account.

For an existing journal, keep using the documented side-by-side Update-Journal procedure in bridges/mt5/README.md. The installer does not migrate existing databases or MT5 tokens automatically. Stop the old server before starting another installation. Never connect a test database to a funded account.

Uninstall removes installer-managed source files and shortcuts, not generated databases or dependencies. Back up apps/web/data before uninstalling. Do not manually delete the remaining folder unless its data is no longer needed. The CI smoke test runs the packaged dependency installer, tests, typecheck and build, and checks preservation of a generated marker file through installation and uninstall, not full application recovery.

This is a preview until the packaging workflow and an interactive Windows installation have been verified.
