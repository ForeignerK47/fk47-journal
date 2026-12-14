# The Journal Lab — Windows installation and recovery

## A. Prerequisites

Use Windows 10/11, Node.js LTS 22 or newer, internet access, and MT5 desktop for automatic synchronization. Install Node from nodejs.org, reopen CMD and run node --version and npm.cmd --version. No global pnpm installation is required.

## B. Download and install

1. Download **The-Journal-Lab.zip** and **The-Journal-Lab.zip.sha256** from the [official release](https://github.com/ForeignerK47/the-journal-lab/releases/tag/v1.1.1). Save both files in the same folder.
2. Open that folder in File Explorer. Click the address bar, type `powershell` and press Enter. Paste this command and press Enter to compare the files.

   ```powershell
   $expected = ((Get-Content -LiteralPath '.\The-Journal-Lab.zip.sha256' -Raw -ErrorAction Stop).Trim() -split '\s+')[0]
   $actual = (Get-FileHash -LiteralPath '.\The-Journal-Lab.zip' -Algorithm SHA256 -ErrorAction Stop).Hash
   if ($expected -match '^[a-fA-F0-9]{64}$' -and $actual -eq $expected) {
     Write-Host 'SHA-256 verified'
   } else {
     Write-Host 'STOP. Download both files again from the same official release.'
   }
   ```

3. Continue only if you see **SHA-256 verified** without errors. The checksum checks the ZIP against the published file. It does not authenticate the publisher.
4. Read [Unsigned CMD files](#unsigned-cmd-files) before extracting. Right-click the ZIP and choose **Extract All**. Use a new folder in your user profile.
5. Open **TradingJournal** and double-click **Install-Journal.cmd**. Leave the command window open while the installer runs. Visit http://127.0.0.1:3000. Use **Start-Journal.cmd** on subsequent days. Press **Ctrl+C** to stop the server.

### Unsigned CMD files

The three CMD scripts are unsigned. Windows may mark files downloaded from the internet and show an **Unknown publisher** warning or **Windows protected your PC**. Cancel the prompt and verify the ZIP as described above.

- **Before extraction**, right-click the verified ZIP in File Explorer. Select **Properties → General**. Near the bottom, look for **Security**, check **Unblock** if present, then select **Apply → OK**. Extract into a new, empty folder.
- **Already extracted?** Keep any existing journal and data intact. Unblocking a ZIP does not change files you already extracted. Extract the verified ZIP again into a separate empty folder. If the ZIP has no **Unblock** option, check **Properties → General** on the specific CMD file in the fresh extraction. Only unblock a script you recognize from that verified package.
- **Still blocked?** If the option is missing, there may be no download flag to remove. If Windows reports a threat, Smart App Control or an administrator blocks the file, or you are unsure, stop and ask for support. Keep Defender, SmartScreen and other protections enabled. Do not run as administrator or change system-wide security policy.

## C. Connect MT5

Follow [the EA instructions](../bridges/mt5/README.md). Create a dedicated account connection in Accounts, enter the actual login, broker server, currency and broker timezone, and copy the token privately. Install and compile the supplied EA in MetaEditor. Allow http://127.0.0.1:3000 in MT5 WebRequest settings and attach the EA to one chart. Enable algorithmic trading for the EA. It reads trade history and can close positions or modify TP and SL. Disable Algo Trading for monitoring only. Verify balance, closed trades, fees and timestamps against MT5. Keep both programs running. Check funded-account rules before using any EA.

## D. Updates

Use Check for updates and Install update in Settings → About (sidebar in v1.0.0), or stop the server and run Update-Journal.cmd. Stable releases must have both ZIP and checksum assets. The new installation is created beside the old one; the old database is not overwritten. Keep the original stopped until migration finishes. Verify trades, account settings, connection and backups before deleting anything. With launcher v1.0.2 or later, a failed in-app updater attempts to restart the original journal. Check the CMD window first. Earlier launchers and manual updates may require starting the original folder yourself. A failed attempt may leave a .failed- folder containing private data. Keep it until recovery has been verified. Never start two copies at once. An existing destination folder blocks retry; inspect it and move it aside only after confirming it is not your working installation. Custom data paths or environment files require manual migration. The v1.0.0 → v1.0.1 Windows upgrade was locally verified with existing trade totals, MT5 reconnection, backup restoration and restart. Future upgrades still require validation.

### Replacing the original v1.1.0

If Risk management already shows a gear beside Today, you have the revised dashboard. The original v1.1.0 updater only offers higher version numbers. For a standard installation, use these steps once.

1. Download and verify the new ZIP and checksum from [v1.1.0](https://github.com/ForeignerK47/the-journal-lab/releases/tag/v1.1.0) using section B. Extract into a new, empty folder. Leave the old installation intact. Stop here if you use a custom data path or environment files, which require separate migration.
2. Stop the original server with **Ctrl+C** and wait for it to exit. Keep it stopped throughout the transfer.
3. Before launching the new copy, copy the **entire** old `apps\web\data` folder into the new `TradingJournal\apps\web` folder. Include any database sidecar files and attachments. If the destination already contains data, stop and use a fresh extraction. Verify the new path ends in `apps\web\data\journal.db`.
4. Run the new `Install-Journal.cmd` and leave the window open. Check your trades, account connection, backup status and the gear on Today. Use the new `Start-Journal.cmd` thereafter. If installation fails, stop the new copy before reopening the original.

## E. Backups and recovery

Version 1.0.2 and later report backup health under Settings → About and retries failures every five minutes. Check older installation folders manually before archiving any files. Default live database: apps/web/data/journal.db. Default external backup root: %USERPROFILE%/Downloads/TradingJournalBackups. Each installation has a separate subfolder; renaming creates a new identity. The first successful daily UTC snapshot is retained, and journal-latest.db is refreshed at startup and hourly. A separate pre-update recovery snapshot is created before migration. Keep copies on another disk. To recover, stop the journal, preserve the entire current data directory, and test a copy of the chosen backup in a separate installation. Do not mix old WAL/SHM files with a restored database. Check integrity and record counts before starting the recovered journal. A backup may predate recent changes.

## F. Troubleshooting

| Symptom                         | Action                                                                                                                                                                          |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| node not recognized             | Install Node LTS and reopen CMD.                                                                                                                                                |
| npm.ps1 cannot be loaded        | Use npm.cmd, not npm, in PowerShell.                                                                                                                                            |
| Unsigned updater script         | Verify the release checksum and use Update-Journal.cmd; it unblocks only its own script. Do not disable system-wide policy. Managed policy may require IT support.              |
| Windows unsafe download warning | Follow [Unsigned CMD files](#unsigned-cmd-files). Stop if Windows reports a threat.                                                                                             |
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

The optional [MT5 profit closer](../bridges/mt5/README.md#position-controls) is part of JournalLabSync 1.200 and requires activation under Today. It can close all positions on the account. Test on demo first.
