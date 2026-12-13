# The Journal Lab — Windows installation and recovery

## A. Prerequisites

Use Windows 10/11, Node.js LTS 22 or newer, internet access, and MT5 desktop for automatic synchronization. Install Node from nodejs.org, reopen CMD and run node --version and npm.cmd --version. No global pnpm installation is required.

## B. Download and install

Download the two matching assets from the repository Releases page. In PowerShell run Get-FileHash -Algorithm SHA256 .\The-Journal-Lab.zip and compare all 64 characters with The-Journal-Lab.zip.sha256. Extract into a new directory in your user profile. Double-click Install-Journal.cmd and wait for installation, tests and build. Keep the CMD window open. Visit http://127.0.0.1:3000. Use Start-Journal.cmd on subsequent days. Ctrl+C stops the server.

## C. Connect MT5

Follow [the EA instructions](../bridges/mt5/README.md). Create a dedicated account connection in Accounts, enter the actual login, broker server, currency and broker timezone, and copy the token privately. Install and compile the supplied EA in MetaEditor. Allow http://127.0.0.1:3000 in MT5 WebRequest settings and attach the EA to one chart. Enable algorithmic trading for the EA. It reads trade history; it does not submit orders. Verify balance, closed trades, fees and timestamps against MT5. Keep both programs running. Check funded-account rules before using any EA.

## D. Updates

Use Check for updates and Install update in Settings → About (sidebar in v1.0.0), or stop the server and run Update-Journal.cmd. Stable releases must have both ZIP and checksum assets. The new installation is created beside the old one; the old database is not overwritten. Keep the original stopped until migration finishes. Verify trades, account settings, connection and backups before deleting anything. With the v1.0.2 launcher, a failed in-app updater attempts to restart the original journal. Check the CMD window first. Earlier launchers and manual updates may require starting the original folder yourself. A failed attempt may leave a .failed- folder containing private data. Keep it until recovery has been verified. Never start two copies at once. An existing destination folder blocks retry; inspect it and move it aside only after confirming it is not your working installation. Custom data paths or environment files require manual migration. The v1.0.0 → v1.0.1 Windows upgrade was locally verified with existing trade totals, MT5 reconnection, backup restoration and restart. Future upgrades still require validation.

## E. Backups and recovery

The v1.0.2 candidate reports backup health under Settings → About and retries failures every five minutes. Check older installation folders manually before archiving any files. Default live database: apps/web/data/journal.db. Default external backup root: %USERPROFILE%/Downloads/TradingJournalBackups. Each installation has a separate subfolder; renaming creates a new identity. The first successful daily UTC snapshot is retained, and journal-latest.db is refreshed at startup and hourly. A separate pre-update recovery snapshot is created before migration. Keep copies on another disk. To recover, stop the journal, preserve the entire current data directory, and test a copy of the chosen backup in a separate installation. Do not mix old WAL/SHM files with a restored database. Check integrity and record counts before starting the recovered journal. A backup may predate recent changes.

## F. Troubleshooting

| Symptom                         | Action                                                                                                                                                                          |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| node not recognized             | Install Node LTS and reopen CMD.                                                                                                                                                |
| npm.ps1 cannot be loaded        | Use npm.cmd, not npm, in PowerShell.                                                                                                                                            |
| Unsigned updater script         | Verify the release checksum and use Update-Journal.cmd; it unblocks only its own script. Do not disable system-wide policy. Managed policy may require IT support.              |
| Windows unsafe download warning | Verify source and checksum before unblocking the downloaded file. Do not bypass warnings for unknown files.                                                                     |
| pnpm UNKNOWN or EPERM           | Close journal and processes using its files; rerun Install-Journal.cmd. Check disk space and permissions. Copy-mode dependencies are configured. Do not delete the data folder. |
| Symlink privilege error         | Use the current CMD distribution, which builds without standalone output. Do not enable Developer Mode merely to bypass an unexplained failure.                                 |
| Folder renamed or moved         | Stop journal and rerun Install-Journal.cmd in the new folder if dependency paths break.                                                                                         |
| Port 3000 in use                | Stop the other journal or identify the listener before restarting.                                                                                                              |
| SQLite WAL or locked database   | Stop the original journal; use the WAL-aware updater. Never delete WAL files to force migration.                                                                                |
| MT5 HTTP 401                    | Verify the token, login and server binding; rotate token only if necessary.                                                                                                     |
| MT5 WebRequest failure          | Check allowed URL, EA settings and journal availability.                                                                                                                        |
| Missing trades or wrong time    | Compare MT5 history and broker timezone; do not create duplicate accounts to force imports.                                                                                     |
| Checksum mismatch               | Stop; download both assets again from the same release.                                                                                                                         |
| Update check unavailable        | Check internet and GitHub availability; keep using the current version.                                                                                                         |

## G. Uninstall

Stop the server, remove the EA from its chart if no longer needed, preserve database and external backups, then delete only the intended installation directory. Node.js can be uninstalled separately if no other applications need it.
