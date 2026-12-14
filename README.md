<div align="center">
  <img src="apps/web/public/journal-lab.svg" width="96" alt="The Journal Lab logo" />
  <h1>The Journal Lab</h1>
  <p><strong>Your trades. Your data. Your journal.</strong></p>
  <p>An open-source trading journal for your desktop PC. Sync trades from MetaTrader 5, review performance and keep your journal and SQLite backups on your computer.</p>
  <p>
    <a href="https://github.com/ForeignerK47/the-journal-lab/releases">Downloads</a> ·
    <a href="#5-installation-from-scratch">Installation</a> ·
    <a href="#7-connect-metatrader-5">MT5 setup</a> ·
    <a href="#11-updating-the-journal">Updates</a> ·
    <a href="#14-troubleshooting">Troubleshooting</a>
  </p>
  <a href="https://github.com/ForeignerK47/the-journal-lab/actions/workflows/mt5-validation.yml"><img src="https://github.com/ForeignerK47/the-journal-lab/actions/workflows/mt5-validation.yml/badge.svg?branch=feature%2Fmt5-auto-sync" alt="Validation workflow" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue" alt="MIT license" /></a>
</div>

> **The Journal Lab v1.1.3** · [Download the Windows CMD package and SHA-256 checksum](https://github.com/ForeignerK47/the-journal-lab/releases/tag/v1.1.3). Back up your journal before upgrading. Verify MT5 synchronization on a demo account before relying on it for a live or funded account.

At the bottom of the desktop sidebar, click the sun for a light theme or the moon for a dark theme. The highlighted icon shows your selection. **Privacy mode** sits just below it.

## Contents

1. [Overview](#1-overview)
2. [Features](#2-features)
3. [How it works](#3-how-it-works)
4. [System requirements](#4-system-requirements)
5. [Installation from scratch](#5-installation-from-scratch)
6. [First launch and daily operation](#6-first-launch-and-daily-operation)
7. [Connect MetaTrader 5](#7-connect-metatrader-5)
8. [Broker timezone and reconciliation](#8-broker-timezone-and-reconciliation)
9. [Using the journal](#9-using-the-journal)
10. [Security and privacy](#10-security-and-privacy)
11. [Updating the journal](#11-updating-the-journal)
12. [Backups and restoration](#12-backups-and-restoration)
13. [Moving or uninstalling](#13-moving-or-uninstalling)
14. [Troubleshooting](#14-troubleshooting)
15. [Developer setup](#15-developer-setup-optional--skip-if-you-only-want-to-trade)
16. [Testing and release process](#16-testing-and-release-process-maintainers-only)
17. [Limitations and FAQ](#17-limitations-and-faq)
18. [Support and license](#18-support-and-license)

## Before you begin — read this first

This guide assumes you have never installed software from GitHub before. You do not need a GitHub account to download a public stable release. You do not need to learn programming.

**What is a ZIP file?** It is a compressed folder. You must extract it before opening the files inside.

**What is PowerShell?** It is a Windows application where you can paste commands. To open it, press the Windows key, type PowerShell and click Windows PowerShell. Do not choose Run as administrator. When this guide gives you a command, copy it, paste it into the window and press Enter. Run commands in order, one at a time, unless a block is specifically described as a script. If you see a red error, stop and read the troubleshooting section.

**What is a .cmd file?** It is a Windows command file. You can normally double-click it like an application. If Windows hides file extensions, open File Explorer, choose View > Show > File name extensions (Windows 11), or View > File name extensions (Windows 10).

**What is localhost?** The address http://127.0.0.1:3000 opens the journal running on your own computer. It is not a public website. It will not work until the journal is started.

**Already have a journal?** Do not delete it or install over it. Follow the update and backup sections instead.

## 1. Overview

**Optional trading feature.** The unified [MT5 EA](bridges/mt5/README.md#position-controls) can close every open position on the account. It is disabled by default. Test on demo before use.

The Journal Lab is an independent fork of [LuxAlgo Trade Journal](https://github.com/LuxAlgo/trade-journal). It adds a Windows-oriented installation workflow and a native MQL5 Expert Advisor (EA) for MT5 account synchronization and position management while retaining the inherited journal features.

The journal runs on your own computer. Your browser is the interface, not the storage location. The default database is a local SQLite file. No paid journal subscription or hosted journal account is required. Optional external AI or market-data providers may have their own fees and privacy policies.

You download The Journal Lab as a ZIP file. Inside are three Windows command files that install, start and update the journal. You do not need to write code. There is no separate EXE installer or Python bridge.

## 2. Features

| Area            | Function                                                                         |
| --------------- | -------------------------------------------------------------------------------- |
| Dashboard       | Review trading performance and account-level statistics                          |
| Risk management | [Review account rules, balances and open MT5 positions](docs/risk-management.md) |
| Trades          | Inspect individual trades, execution details and journal annotations             |
| Reports         | Analyze trading performance and patterns                                         |
| Calendar        | Review trading activity by date                                                  |
| Journal         | Maintain daily trading reviews                                                   |
| Notebook        | Keep trading notes                                                               |
| Playbooks       | Organize trading setups and review adherence                                     |
| Missed trades   | Record opportunities not taken                                                   |
| Progress        | Review development over time                                                     |
| Prop firms      | Track funded-account information                                                 |
| Accounts        | Separate trading accounts and monitor MT5 connection status                      |
| Import          | Manual and supported file-based imports                                          |
| Settings        | Configure optional integrations and preferences                                  |
| MT5 EA          | Synchronize buy/sell deals, balance, equity and open positions                   |
| Backups         | Automatic daily and hourly SQLite snapshots                                      |
| Updates         | Stable-release checking and in-place installation                                |

MT5 is the custom automatic synchronization integration of this fork. Other inherited integrations are not independently certified by The Journal Lab.

## 3. How it works

```text
MetaTrader 5 desktop
  └── JournalLabSync.mq5 (sync and position management)
        └── HTTP POST + private connection token
              └── 127.0.0.1:3000/api/mt5-sync
                    └── Next.js journal server
                          ├── SQLite database
                          ├── Analytics and browser interface
                          └── Daily and hourly backup snapshots
```

The EA sends account-bound data using a token. The server validates incoming deals, maps them into executions and reconstructs trades. MT5 deal identifiers are used to avoid duplicate imports. The EA attempts incremental synchronization after trade activity, sends account snapshots on its timer and performs a full history reconciliation approximately hourly.

Both the MT5 terminal and journal server must be running. JournalLabSync can close open positions and change protective levels while Algo Trading is enabled. Secure the dashboard and use a demo account for validation.

## 4. System requirements

| Requirement      | Recommendation                                                                  |
| ---------------- | ------------------------------------------------------------------------------- |
| Operating system | Windows 10 or 11                                                                |
| Node.js          | LTS, version 22 or newer; Node 24 is used in CI                                 |
| Package manager  | pnpm 11.0.8, invoked automatically through npm                                  |
| Browser          | Current Edge, Chrome, Firefox or equivalent                                     |
| Trading terminal | MetaTrader 5 desktop for Windows                                                |
| Network          | Internet for dependencies, GitHub updates and broker connectivity               |
| Storage          | Sufficient space for source, dependencies, builds, data and backups             |
| Permissions      | Writable local user folder; normal journal operation does not require elevation |

Developer Mode, Python, Docker and global pnpm installation are not required for the normal Windows CMD workflow. Git is optional unless cloning or developing the project.

Official downloads: [Node.js](https://nodejs.org/en/download), [MetaTrader 5](https://www.metatrader5.com/en/download), [Git for Windows](https://git-scm.com/download/win).

## 5. Installation from scratch

### 5.1 Install Node.js

Download the Windows LTS installer from [nodejs.org](https://nodejs.org/en/download). Click the Windows Installer (.msi) download for your computer (usually x64). Open the downloaded file from Downloads. Click Next, read and accept the license if you agree, keep the default installation location and components, then click Install. Windows may request permission to install Node itself. Click Finish when it completes. Close any old PowerShell windows and open a new one so Windows recognizes Node. Alternatively, if Windows Package Manager is available:

```powershell
winget install --id OpenJS.NodeJS.LTS -e
```

Verify the installation:

```powershell
node --version
npm.cmd --version
where.exe node
where.exe npm.cmd
```

Node must report version 22 or newer. Use npm.cmd rather than npm in PowerShell to avoid npm.ps1 execution-policy errors.

### 5.2 Download the journal

Open [The Journal Lab Releases](https://github.com/ForeignerK47/the-journal-lab/releases) in your browser. Find the latest published stable release, scroll down to Assets and expand it if necessary. Click each of the two filenames below. Wait for both downloads to finish. Do not select GitHub's automatically generated Source code (zip), because it may not contain the installed-version file.

- The-Journal-Lab.zip
- The-Journal-Lab.zip.sha256

If no stable release exists, do not assume a version has been published. Developers and testers may obtain a development artifact from a successful [MT5 validation run](https://github.com/ForeignerK47/the-journal-lab/actions/workflows/mt5-validation.yml). GitHub Actions artifacts are outer ZIP containers; extract them first to obtain the inner distribution ZIP and checksum. Development artifacts are not stable releases and may lack version metadata required by the in-app updater.

### 5.3 Verify the download

Open PowerShell. Assuming both release files are in Downloads:

```powershell
Set-Location "$env:USERPROFILE\Downloads"
Get-FileHash -LiteralPath ".\The-Journal-Lab.zip" -Algorithm SHA256
Get-Content -LiteralPath ".\The-Journal-Lab.zip.sha256"
```

Compare all 64 hexadecimal characters, ignoring letter case. For an automatic comparison:

```powershell
$expected = ((Get-Content ".\The-Journal-Lab.zip.sha256" -Raw).Trim() -split '\s+')[0]
$actual = (Get-FileHash ".\The-Journal-Lab.zip" -Algorithm SHA256).Hash
if ($expected -notmatch '^[a-fA-F0-9]{64}$' -or $actual -ne $expected) { throw "Checksum mismatch. Stop." }
Write-Host "SHA-256 verified"
```

A checksum detects corruption or mismatch against the published checksum; it is not a digital publisher signature. Only download from the intended repository.

#### If Windows warns about unsigned CMD files

Windows may show **Unknown publisher** or **Windows protected your PC** for the unsigned `Install-Journal.cmd`, `Start-Journal.cmd` or `Update-Journal.cmd` scripts. Cancel the prompt while you check the download.

1. Confirm you downloaded both files from the [official release](https://github.com/ForeignerK47/the-journal-lab/releases/tag/v1.1.3) and verified the SHA-256 checksum above. **Stop if the values differ.**
2. In File Explorer, right-click the verified **The-Journal-Lab.zip** and choose **Properties → General**. If **Unblock** appears under Security, check it, then select **Apply → OK**.
3. Choose **Extract All** into a new, empty folder. If you already extracted the ZIP, repeat extraction into a different empty folder. Preserve your existing installation and data.
4. If **Unblock** is absent or a warning persists, follow the [Windows troubleshooting steps](docs/windows-installation.md#unsigned-cmd-files). Keep Windows security protections enabled.

### 5.4 Extract into a new folder

Press Windows+E to open File Explorer. Click Downloads on the left. Find The-Journal-Lab.zip (not the checksum file). Right-click it, choose Extract All, select a new folder such as Downloads\JournalLab-Fresh, and click Extract. Open the extracted folder and then the TradingJournal folder. You should see Install-Journal.cmd, Start-Journal.cmd and Update-Journal.cmd. Alternatively, use these PowerShell commands:

```powershell
$destination = Join-Path $env:USERPROFILE "Downloads\JournalLab-Fresh"
if (Test-Path $destination) { throw "Choose a new empty destination." }
Expand-Archive -LiteralPath ".\The-Journal-Lab.zip" -DestinationPath $destination
Set-Location (Join-Path $destination "TradingJournal")
Get-ChildItem
```

Never extract over a working journal. The internal directory is currently named TradingJournal for distribution compatibility.

### 5.5 Install and build

Find Install-Journal.cmd inside the extracted TradingJournal folder and double-click it. A black command window opens. This is normal. You may see many lines of text while dependencies download. Wait until the installation finishes; do not press keys or close the window. If Windows displays a security warning, verify the source and checksum first; do not run an untrusted file. Alternatively, open PowerShell in that folder by clicking the File Explorer address bar, typing powershell and pressing Enter, then run:

```powershell
.\Install-Journal.cmd
```

The installer downloads the software libraries needed by the journal, checks that the code works, and prepares the application to run on your computer. It then starts the journal. Allow it to finish; do not close the window during installation. A successful installation reports:

```text
Installation and validation complete.
```

If any stage fails, resolve the error before proceeding. Do not skip validation.

### 5.6 Manual equivalent commands (advanced)

Run from the repository root, one command at a time, checking each result:

```powershell
npm.cmd exec --yes --package=pnpm@11.0.8 -- pnpm install --frozen-lockfile --package-import-method=copy
npm.cmd exec --yes --package=pnpm@11.0.8 -- pnpm test
npm.cmd exec --yes --package=pnpm@11.0.8 -- pnpm typecheck
$env:JOURNAL_LOCAL_BUILD = "1"
npm.cmd exec --yes --package=pnpm@11.0.8 -- pnpm build
Remove-Item Env:JOURNAL_LOCAL_BUILD
.\Start-Journal.cmd
```

Use Start-Journal.cmd for everyday operation. It also enables automatic backups and allows the update button to work.

## 6. First launch and daily operation

Open [http://127.0.0.1:3000](http://127.0.0.1:3000). A fresh journal should not contain your previous trades until you import or synchronize them.

For later sessions, double-click Start-Journal.cmd or run:

```powershell
.\Start-Journal.cmd
```

Keep the CMD window open while trading. Closing the browser tab does not necessarily stop the server. To stop the server, press Ctrl+C in its terminal and confirm if prompted. Check that port 3000 is no longer listening before starting another installation:

```powershell
Get-NetTCPConnection -LocalPort 3000 -State Listen -ErrorAction SilentlyContinue
```

No output normally means there is no listener. Do not terminate an unfamiliar process just because it uses the port.

## 7. Connect MetaTrader 5

### 7.1 Prepare your account

Start with a demo account. For live or funded accounts, confirm the broker or prop firm's EA rules first. Obtain the exact MT5 login, broker server name, account currency and broker timezone. Do not enter your trading password into the journal's MT5 connection form.

### 7.2 Create the connection

Open the journal in your browser. In the left sidebar click Accounts. Choose **New prop account** and MetaTrader 5 for [prop firm objectives and expenses](docs/prop-firms.md#linked-trading-accounts), or **Personal MT5 account** for standalone sync. Enter the actual login, server and currency. Configure the broker timezone or fixed UTC offset as described below. Copy the generated one-time token privately. Each account needs its own connection and token.

### 7.3 Install the EA

Open your broker's MT5 desktop application and sign into your demo trading account. In the top-left menu click File, then Open Data Folder. A File Explorer window opens. Double-click MQL5, then Experts. Leave that window open. Open a second File Explorer window and navigate to the journal folder you extracted earlier. From your journal installation, copy:

```text
bridges\mt5\JournalLabSync.mq5
```

into that Experts folder. To copy it, select the file, press Ctrl+C, switch to the Experts folder and press Ctrl+V. Do not move or delete the original file.

### 7.4 Compile

Switch back to MT5 and press F4 to open MetaEditor. In MetaEditor choose File > Open and select the copied JournalLabSync.mq5 file in the Experts folder. Press F7 to compile it. Look at the Errors tab at the bottom of MetaEditor. Require zero compilation errors. Review warnings before proceeding. The source distribution does not include a compiled EX5.

Return to MT5 and refresh Expert Advisors in the Navigator if necessary.

### 7.5 Allow the local WebRequest

Go to Tools > Options > Expert Advisors. Enable Allow WebRequest for listed URL and add exactly:

```text
http://127.0.0.1:3000
```

Do not enable DLL imports for this EA. No remote journal URL is supported by the EA.

### 7.6 Attach and configure

Return to MT5. Open a chart by right-clicking a symbol in Market Watch and selecting Chart Window. Press Ctrl+N to show Navigator if it is hidden. Expand Expert Advisors. If the EA is missing, right-click Expert Advisors and select Refresh. Drag JournalLabSync onto the chart. In the settings dialog open Inputs and enter the values below. The chart symbol and timeframe do not restrict the account history collected. Configure:

| Input       | Value                               |
| ----------- | ----------------------------------- |
| JournalUrl  | http://127.0.0.1:3000/api/mt5-sync  |
| SyncToken   | Your private token from the journal |
| SyncSeconds | 1 (default)                         |

In the EA dialog, allow algorithmic trading in the Common tab, then click OK. Check the Algo Trading button in the main MT5 toolbar and enable it if required. This EA can close positions and edit TP/SL.

### 7.7 Confirm synchronization

Press Ctrl+T in MT5 to show the Toolbox, then click Experts. Look for Journal sync OK messages. Open Accounts in the journal and check last synchronization, balance, equity and open positions. A zero-deal heartbeat is not necessarily an error. Successful logs may be suppressed between full syncs or new deals.

The connection indicator uses the time of the last successful message from MT5. It cannot directly see whether your terminal is open. If it becomes delayed or offline, check both applications.

### 7.8 Multiple accounts and token rotation

Use a separate running MT5 terminal for each simultaneously synchronized account. Bind each token to the correct login and server. Avoid attaching multiple copies of the EA for the same account. If a token is exposed, rotate it in the journal and replace the EA input. Disconnecting revokes synchronization access; do not assume it deletes historical trades.

Official reference: [MQL5 WebRequest](https://www.mql5.com/en/docs/network/webrequest).

## 8. Broker timezone and reconciliation

MT5 timestamps follow broker server time. Your Windows timezone is not necessarily the broker timezone.

Use a verified historical IANA timezone if the broker follows a known daylight-saving schedule. Otherwise use a fixed UTC offset only when appropriate. Example offsets: UTC+2 = 120 minutes; UTC+3 = 180 minutes; UTC-5 = -300 minutes. These are examples, not broker-specific recommendations.

Compare the broker clock with a trusted UTC clock and confirm historical DST rules with the broker. Ambiguous DST timestamps can be rejected rather than silently guessed.

Before trusting statistics, compare journal and MT5 account history for:

- Symbols, direction, volume, entry and exit prices.
- Open and close timestamps.
- Gross P&L, commission, swap, fees and net P&L.
- Partial exits, hedging and reversals.
- Balance, equity and open positions.
- Reconnection and duplicate prevention after restarting both applications.

Use demo trades for testing; never place a funded-account trade solely to test the journal. Deposits and withdrawals are not ordinary trade P&L. Observed SL/TP changes are snapshots, not guaranteed complete historical order records.

## 9. Using the journal

Start with Accounts to select or create the account you want to analyze. Review Dashboard for aggregate statistics, Trades for individual records, Calendar for daily activity and Reports for patterns. Add notes and review setups in Journal, Notebook and Playbooks. Use Missed trades to record opportunities not executed, and Prop firms to organize funded-account information.

Do not manually import the same executions into an MT5-synchronized account unless you have verified how they will be reconciled. Separate manual or imported accounts are safer for unrelated data.

Optional AI and market-data settings are not necessary for basic MT5 synchronization. If enabled, they may send selected information to external providers. Review provider terms and the [market-data documentation](docs/market-data.md).

## 10. Security and privacy

The Windows launcher binds the server to 127.0.0.1. Do not forward port 3000 to the internet. Keep tokens, database files, backups, attachments, encryption keys and API credentials private. Local storage does not mean every file is encrypted. Optional external integrations can transmit data outside your computer.

The default database path relative to the installation root is:

```text
apps\web\data\journal.db
```

Preserve the entire data directory, including ancillary files and any SQLite sidecars, when making a stopped-server copy. Never upload your data directory to GitHub. Do not share screenshots containing tokens or private account details.

Advanced environment settings are documented in [.env.example](.env.example). Custom data directories or environment files require manual update planning. Do not change these settings merely to follow the standard installation guide.

## 11. Updating the journal

### 11.1 In-app update

For a versioned stable installation launched with Start-Journal.cmd:

1. Open Settings → About and click Check for updates (v1.0.1 and later). In v1.0.0, the button is in the sidebar.
2. Review installed and latest stable version.
3. If a newer version is available, save your work and click Install update.
4. Follow the CMD window. The server will stop for migration.
   **From v1.1.1 or earlier**, stop the journal and save [Update-Journal.ps1](https://raw.githubusercontent.com/ForeignerK47/the-journal-lab/eb74f17b879565e2b7def7d0191ebd9ac23513d2/Update-Journal.ps1) over the same file in your existing installation. Verify the script SHA-256 against the release notes, then run **Update-Journal.cmd** there. After success, run **Start-Journal.cmd** in that folder. The older built-in updater still creates a sibling installation unless you replace the script first.

**From v1.1.2 onward**, use Settings → About → Install update. Keep the launcher open and leave the application stopped during installation. The updater verifies the package, takes a recovery snapshot, temporarily stages program files, and builds at the original path. The entire apps/web/data directory stays in place. A failed build attempts rollback. If interrupted, preserve any .journal-stage-* directory for recovery. Custom data directories and environment files require manual migration.

### 11.2 Manual CMD update

Stop the journal and run from its root:

```powershell
.\Update-Journal.cmd
```

This uses the local PowerShell updater and checks for a stable release. Start the journal from the same folder. Do not use a stale updater from a development ZIP as if it were the current stable updater.

### 11.3 Older or unversioned installations

If JOURNAL_VERSION is missing, the in-app updater cannot reliably compare installed versions. Keep the original installation and external backups. Use a tested migration path or request help before moving live data. Never invent a version file to bypass the guard.

### 11.4 Post-update checklist

Verify account count, trade count, P&L, annotations, attachments, MT5 token binding, connection heartbeat and backups. Recompile and replace the EA manually if release notes require an EA update.

Starting with v1.0.2, the launcher attempts to restart the original journal if its updater returns a failure. Check the CMD window before starting any copy manually. If the new launcher was started but the application fails to load, stop it and use Start-Journal.cmd in the original folder. Any trades or annotations added only to the new database will not automatically appear in the old copy. Preserve both before attempting recovery.

## 12. Backups and restoration

### 12.1 Automatic backups

Start-Journal.cmd enables SQLite online backup. The journal verifies a snapshot at startup and hourly, refreshes journal-latest.db and retains the first successful snapshot of each UTC day. The updater also saves a separate verified pre-update snapshot. Keep these files private.

Starting with v1.0.2, Settings → About shows the last verified backup this session, daily file count and other installation folders when readable. A failed backup triggers an alert and retries every five minutes. Check disk space, write permissions and hard-link support. Retention is manual. Before moving old folders to another disk, identify the active installation and test a restore. Keep the matching encryption key separately protected.

Default backup location:

```text
%USERPROFILE%\Downloads\TradingJournalBackups\<installation-id>\journal-YYYY-MM-DD.db
```

The installation ID is derived from the real database directory path. Moving or renaming the installation can create a new backup subfolder. The backup code verifies SQLite integrity and normalizes the snapshot journal mode. The destination filesystem must support hard links.

List backups in PowerShell:

```powershell
Get-ChildItem "$env:USERPROFILE\Downloads\TradingJournalBackups" -Recurse -Filter "journal-*.db" |
  Sort-Object LastWriteTime -Descending |
  Select-Object FullName, Length, LastWriteTime
```

These are database snapshots, not necessarily complete backups of attachments and encryption keys. Keep a separate copy of the entire stopped data directory on another disk.

### 12.2 Manual full backup

Stop the server and verify port 3000 is free. Run from the journal root:

```powershell
if (Get-NetTCPConnection -LocalPort 3000 -State Listen -ErrorAction SilentlyContinue) { throw "Stop the journal first." }
$backup = Join-Path $env:USERPROFILE ("Downloads\JournalLab-FullBackup-" + (Get-Date -Format "yyyyMMdd-HHmmss"))
if (Test-Path $backup) { throw "Backup destination exists." }
Copy-Item -LiteralPath ".\apps\web\data" -Destination $backup -Recurse
Get-ChildItem -LiteralPath $backup
```

Keep this copy private and preferably on another physical drive. Do not copy only a live journal.db while SQLite is writing to WAL.

### 12.3 Test a database backup without touching live data

Run from a working installation root after dependencies are installed. Set the source to the actual backup file you selected:

```powershell
$source = Read-Host "Enter the full path to the backup .db file"
$test = Join-Path ([IO.Path]::GetTempPath()) ("JournalLab-Restore-" + [guid]::NewGuid())
New-Item -ItemType Directory -Path $test | Out-Null
Copy-Item -LiteralPath $source -Destination (Join-Path $test "restored.db")
Push-Location ".\apps\web"
node -e "const D=require('better-sqlite3');const d=new D(process.argv[1],{readonly:true,fileMustExist:true});try{const r=d.pragma('integrity_check',{simple:true});console.log('Integrity:',r);if(r!=='ok')process.exitCode=1;for(const t of ['trades','accounts'])console.log(t,d.prepare('SELECT COUNT(*) AS n FROM '+t).get().n)}finally{d.close()}" (Join-Path $test "restored.db")
Pop-Location
```

An integrity result of ok verifies SQLite structural integrity, not that every recent trade or attachment is present. Compare record counts and dates with your expectations.

### 12.4 Restore safely

Restore into a separate, stopped installation, not over the only working database. Preserve the destination's entire existing data directory under a different name first. For full restoration, copy the complete stopped data backup into the new data directory. For database-only restoration, use a verified normalized snapshot and separately restore necessary ancillary files from a matching backup. Never combine unrelated WAL or SHM files with a restored database.

Start only the restored installation and verify account settings, trades, P&L and attachments. Reconnect MT5 if needed. Do not delete the original until the restored copy is accepted.

## 13. Moving or uninstalling

To move or rename the installation, stop the server, make a full backup, move the installation root (the folder containing Start-Journal.cmd) to a new unused location, and rerun Install-Journal.cmd to repair dependency paths. For example, Downloads\\The Journal Lab can be the installation root without an extra wrapper folder. Verify trades, MT5 reconnection and a fresh external backup before removing the previous copy. Automatic backup identity may change. Updates keep this path.

To uninstall, stop the server, remove the EA from its MT5 chart if no longer needed, preserve the data and external backups, then delete only the intended installation folder through File Explorer. Node.js can be removed separately from Windows Settings > Apps if no other software needs it. Removing the journal does not remove your broker's MT5 history.

## 14. Troubleshooting

| Problem                    | What to do                                                                                        |
| -------------------------- | ------------------------------------------------------------------------------------------------- |
| Node not recognized        | Install Node LTS and reopen the terminal; run where.exe node                                      |
| npm.ps1 cannot be loaded   | Use npm.cmd in PowerShell                                                                         |
| pnpm UNKNOWN / EPERM       | Close journal and file-using processes, verify permissions and disk space, rerun installer        |
| Symlink privilege error    | Use current local CMD build; do not enable Developer Mode merely to bypass an unexplained failure |
| Missing BUILD_ID           | Run Install-Journal.cmd successfully                                                              |
| Port 3000 already in use   | Identify the listener; stop the other journal                                                     |
| Browser does not open      | Open http://127.0.0.1:3000 manually                                                               |
| Unsafe download warning    | Verify origin and checksum before trusting the file                                               |
| Unsigned PowerShell script | Use Update-Journal.cmd; do not disable system-wide execution policy                               |
| Update destination exists  | Inspect it; move failed staging folder aside only after identifying the working installation      |
| Checksum mismatch          | Stop and redownload both assets from the same release                                             |
| No stable release found    | Continue with current installation; check Releases                                                |
| SQLite busy / WAL          | Stop the journal; use WAL-aware migration; never delete live sidecars                             |
| MT5 HTTP 401               | Verify token and exact login/server binding                                                       |
| MT5 WebRequest fails       | Check allowed URL, EA inputs, Algo Trading and local server                                       |
| Incorrect trade timestamps | Verify broker timezone and historical DST                                                         |
| Missing history            | Check broker history availability and EA logs; reconcile manually                                 |
| Backup missing             | Check server logs, folder permissions, free space and hard-link support                           |

### 14.1 Dependency repair

From the installation root, with the journal stopped:

```powershell
npm.cmd exec --yes --package=pnpm@11.0.8 -- pnpm install --frozen-lockfile --force --package-import-method=copy
.\Install-Journal.cmd
```

This reinstalls dependencies; it is not a database reset. If it fails, retain the error output and seek help. Do not delete the data folder or disable antivirus protections.

### 14.2 Identify a port conflict

```powershell
Get-NetTCPConnection -LocalPort 3000 -State Listen -ErrorAction SilentlyContinue |
  Select-Object LocalAddress, LocalPort, OwningProcess
```

Use Task Manager to identify the owning process. Close it normally if it is your old journal.

### 14.3 PowerShell policy

The supplied Update-Journal.cmd uses process-scoped RemoteSigned and unblocks its own updater script. Managed enterprise policies can still prevent execution. Do not set execution policy to Unrestricted or Bypass globally. See [Microsoft execution policy documentation](https://learn.microsoft.com/en-us/powershell/module/microsoft.powershell.core/about/about_execution_policies).

## 15. Developer setup (optional — skip if you only want to trade)

Install [Git](https://git-scm.com/download/win) and Node LTS. Clone the active branch:

```powershell
git clone --branch feature/mt5-auto-sync https://github.com/ForeignerK47/the-journal-lab.git
Set-Location the-journal-lab
npm.cmd exec --yes --package=pnpm@11.0.8 -- pnpm install --frozen-lockfile --package-import-method=copy
npm.cmd exec --yes --package=pnpm@11.0.8 -- pnpm dev
```

Development mode is not the supported production updater path. Keep development databases separate from real trading data.

Repository layout:

```text
apps/web/                  Next.js application and SQLite server
packages/core/             Trade reconstruction and analytics
packages/importers/        Import adapters
bridges/mt5/               Native MQL5 EA
docs/                      Documentation
.github/workflows/         Validation and release automation
Install-Journal.cmd        Dependency installation and build
Start-Journal.cmd          Local launcher
Journal-Launcher.cjs       Server and update handoff
Update-Journal.cmd         Manual update entry point
Update-Journal.ps1         Stable release migration
```

## 16. Testing and release process (maintainers only)

Run from the repository root:

```powershell
npm.cmd exec --yes --package=pnpm@11.0.8 -- pnpm test
npm.cmd exec --yes --package=pnpm@11.0.8 -- pnpm typecheck
node --check Journal-Launcher.cjs
Push-Location apps\web
node --test upgrade-snapshot.test.cjs
Pop-Location
$env:JOURNAL_LOCAL_BUILD = "1"
npm.cmd exec --yes --package=pnpm@11.0.8 -- pnpm build
Remove-Item Env:JOURNAL_LOCAL_BUILD
```

CI validates Windows and Ubuntu, updater syntax, automated tests, WAL-aware migration, type checking, production build and Windows CMD installation without starting the server. The distribution job packages tracked source and generates SHA-256. These tests do not compile the EA or prove the full live updater path. Local Windows acceptance of v1.0.1 separately verified the one-click upgrade from v1.0.0, existing trade totals, MT5 heartbeat, relocation, SQLite backup restoration and restart. Newly executed trades after the upgrade and failure recovery were not part of that live test.

Maintainers: use [Actions](https://github.com/ForeignerK47/the-journal-lab/actions) to verify the exact revision, then dispatch The Journal Lab draft release on the development branch with a stable version such as v1.0.0. Review the generated draft, version metadata, ZIP and checksum. Perform local acceptance testing and updater recovery testing before publication. Draft releases are not offered by the stable updater.

## 17. Limitations and FAQ

**Is it free?** The journal is MIT-licensed; optional external services can charge separately.

**Does it trade for me?** No. The MT5 EA reads account history and position snapshots.

**Does MT5 have to remain open?** Yes, for live synchronization. The journal also needs to be running.

**Can it import unlimited history?** No. The EA currently limits a full synchronization to 20,000 buy/sell deals. Broker-truncated or corrected history may require manual reconciliation.

**Does it record every SL/TP modification?** No. Changes between observed snapshots may be missed.

**Does it handle every broker timezone?** Historical timezone conversion depends on correct configuration; ambiguous DST timestamps may be rejected.

**Can I use it with a funded account?** Only if the relevant rules allow the EA. Test on demo first.

**Is there an EXE installer?** No supported EXE distribution. Use the CMD ZIP.

**Does the update also replace the EA?** No. EA copying and compilation are manual.

**Is a backup on Downloads enough?** No. A failure of the same disk can destroy both the journal and its backups.

**Where do I open the journal?** Run **Start-Journal.cmd** and open **http://127.0.0.1:3000** in a browser on the same PC. The Windows launcher listens only on localhost.

**Is CI success a guarantee?** No. Broker behavior, MT5 compilation, local permissions and full live updates require separate acceptance testing.

## 18. Support and license

For bugs, use [GitHub Issues](https://github.com/ForeignerK47/the-journal-lab/issues). Include journal version or commit, Windows and Node versions, steps to reproduce and sanitized error messages. Never attach private databases, tokens or account credentials.

Additional resources:

- [Windows installation and recovery guide](docs/windows-installation.md)
- [MT5 EA setup](bridges/mt5/README.md)
- [GitHub releases](https://github.com/ForeignerK47/the-journal-lab/releases)
- [Validation runs](https://github.com/ForeignerK47/the-journal-lab/actions)
- [MIT license](LICENSE)
- [Upstream trademark policy](TRADEMARKS.md)
- [Original LuxAlgo Trade Journal](https://github.com/LuxAlgo/trade-journal)

**Optional trading feature.** The unified [MT5 EA](bridges/mt5/README.md#position-controls) can close every open position on the account. It is disabled by default. Test on demo before use.

The Journal Lab is an independent fork, not affiliated with or endorsed by LuxAlgo or MetaQuotes. Original copyright and license notices are retained. The software is provided as-is. It is a recordkeeping and analysis tool, not investment advice or a guarantee of trading performance.
