# The Journal Lab — MT5 Expert Advisor setup

Opening Dashboard requests complete history for every active MT5 connection. JournalLabSync 1.202 accepts this request during a normal heartbeat and schedules a full replay on the next timer cycle. With version 1.201 and auto-close enabled or a command outstanding, the journal waits for a regular full sync to avoid interrupting the session. Update the EA to 1.202 for immediate requests. After twelve seconds, Dashboard shows saved data with a warning and keeps checking.

Version 1.201 reports commissions separately from total costs. To upgrade, replace the EA source, compile with F7 and reload one instance with the existing token. The first full history sync adds commissions to matching deals. Use SyncSeconds = 1 for the default heartbeat. Existing installations may retain older inputs. See the [risk guide](../../docs/risk-management.md).

Do not use on a funded account until CI passes, the EA compiles, demo reconciliation succeeds and your prop firm permits automated trading.

## Install

Follow the [main installation guide](../../README.md#5-installation-from-scratch). Use a verified stable release when available, or a validated development artifact for testing. Extract to a new permanent local folder. Install Node.js 22 or newer separately if needed (Node 24 is used in CI). Double-click Install-Journal.cmd without administrator privileges. It installs pinned pnpm dependencies using copy mode, runs tests and type checking, builds and starts the journal. Developer Mode is not required for the local build. Do not bypass failed validation. For later sessions double-click Start-Journal.cmd. Keep its window open; the server listens only on 127.0.0.1:3000. Do not delete or replace the folder containing your database. Back up the journal before updates.

## Connect a demo MT5 account

1. Open Accounts in the journal and create an MT5 connection using exact login, server and currency. Set the broker's historical IANA timezone if known, otherwise use its fixed UTC offset. Never substitute your own local timezone for broker time.
2. Copy the one-time token privately.
3. In MT5 select File > Open Data Folder. Copy JournalLabSync.mq5 from this directory into MQL5/Experts.
4. Open MetaEditor (F4), open the EA and compile (F7). Require zero errors.
5. In MT5 Tools > Options > Expert Advisors, allow WebRequest for http://127.0.0.1:3000.
6. Attach the EA to one chart, enter the token and allow algorithmic trading if required by the terminal. With Algo Trading enabled the journal can close positions and modify protective levels. Do not enable DLL imports.
7. Check Experts logs and the journal Accounts page. Compare execution count, timestamps, net P&L, fees and open positions against MT5. Test restart, partial exit, reversal, hedge and SL/TP updates.
8. Repeat with a separate running terminal and unique token for each account. Disconnect or rotate tokens in the journal as needed.

## Optional Windows build helper

With the official MetaTrader installation on your PC, open PowerShell in this directory and run `./Build-EA.ps1`. If needed, pass `-MetaEditor` followed by the quoted full path to your installed MetaEditor64.exe. The helper uses a fresh temporary directory, prints the compiler log and reports the EX5 path after a clean build. Copy the compiled file into the demo terminal's MQL5/Experts directory and refresh Navigator. The script leaves existing terminals and EA inputs alone. If script execution is restricted or your compiler log uses different wording, use the F7 steps above.

## Limits

Incremental updates with hourly full reconciliation; 20,000-deal full-history limit; ambiguous DST times rejected; observed SL/TP history can miss changes between snapshots; no separate balance-only adjustments in trade P&L; broker-truncated or corrected history requires manual reconciliation. Reversal fees are allocated pro rata. No compiled EA is included. The CMD source distribution requires Node.js and internet access for initial dependency installation. Never commit tokens or personal trading data.

## Local backups and updates

The launcher enables a SQLite online backup at startup and refreshes journal-latest.db hourly and preserves the first successful snapshot of each UTC day. The Windows launcher defaults to %USERPROFILE%/Downloads/TradingJournalBackups, with a separate subfolder for each installation path. Backups are retained indefinitely; keep them private and periodically copy them to another disk. Close the server before double-clicking Update-Journal.cmd, or use Settings → About on a versioned stable installation (sidebar in v1.0.0). The v1.1.2 updater keeps the installation path and data directory unchanged. See the [upgrade instructions](../../docs/windows-installation.md). EA updates still require manual copy and compilation.

## Position controls

Remove **both** old EAs before attaching the new JournalLabSync once. The updated journal and EA are required together. Use the existing token. The EA reports the current login, server and currency to the journal for verification against the saved connection. Secure access to the journal before allowing trading. Anyone with dashboard access can request position changes. Use a demo account first.

- In Risk management → Today, open the gear, enter daily profit and loss amounts and check auto-close to close all positions at either net threshold. Zero disables that side. Re-enable explicitly after upgrading. Green means enabled, red means off. If Awaiting MT5 appears, execution is unconfirmed. Each enabled limit triggers once per trading day at its saved value. Turning it on persists across sessions and uses subsequent saved targets, including target reductions. A qualifying reading can immediately close **every position on this account**, including positions from other EAs. Wait for armed status. Switching off applies after sync. Disable Algo Trading in MT5 to stop new requests directly. Submitted orders can still execute.
- Today includes buy/sell results, commission, fees and swaps plus full floating profit. A net 100 goal with 20 paid and no other results requires 120 gross. Separate balance operations are excluded. The EA checks ticks and a 100 ms timer between sync calls. Network delays, fills, fees and rejection can affect the outcome. Automatic closes retry remaining positions while armed. Pending orders stay in place and new trades are possible after completion.
- Use Close for full size or choose a percentage or lot amount that meets the broker volume step. TP/SL takes absolute prices. Blank leaves a level unchanged and zero removes it. Select up to 30 rows for full closes or select one symbol for bulk TP/SL. Review all tickets before confirming.
- Manual requests expire after five seconds if undelivered. Each batch is sent once and may succeed only in part. Check positions and the Experts log before retrying. Avoid concurrent changes, particularly on netting accounts where a partial reduction uses an opposite deal. Disable Algo Trading for monitoring only.

## Catching up after downtime

Keep MT5 connected with JournalLabSync 1.202 running. After a journal restart or a gap of more than 30 seconds, the journal requests full history before accepting further partial updates. If a heartbeat arrives first, a single HTTP 409 in Experts followed by a full retry about five seconds later is expected. Existing trades are matched by ticket.

In Accounts, check **Last full history sync**. Choose **Sync full history** to request another pass without changing your token. Wait for the timestamp to advance. If it stays pending, check Experts and compare MT5 History with the journal before relying on totals. Never clear trades to force a refresh.

A reconstructed daily reset uses the starting balance and broker deal cash only when they reconcile with the current balance. Check it against the broker statement. Where reset equity matters and positions were held across reset, enter the verified reference. History cannot reveal unobserved intraday equity extremes.
