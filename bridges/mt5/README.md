# The Journal Lab — MT5 Expert Advisor setup

Version 1.101 reports commissions separately from total costs. To upgrade, replace the EA source, compile with F7 and reload one instance with the existing token. The first full history sync adds commissions to matching deals. Use SyncSeconds = 1 for the default heartbeat. Existing installations may retain older inputs. See the [risk guide](../../docs/risk-management.md).

Do not use on a funded account until CI passes, the EA compiles, demo reconciliation succeeds and your prop firm permits passive EAs.

## Install

Follow the [main installation guide](../../README.md#5-installation-from-scratch). Use a verified stable release when available, or a validated development artifact for testing. Extract to a new permanent local folder. Install Node.js 22 or newer separately if needed (Node 24 is used in CI). Double-click Install-Journal.cmd without administrator privileges. It installs pinned pnpm dependencies using copy mode, runs tests and type checking, builds and starts the journal. Developer Mode is not required for the local build. Do not bypass failed validation. For later sessions double-click Start-Journal.cmd. Keep its window open; the server listens only on 127.0.0.1:3000. Do not delete or replace the folder containing your database. Back up the journal before updates.

## Connect a demo MT5 account

1. Open Accounts in the journal and create an MT5 connection using exact login, server and currency. Set the broker's historical IANA timezone if known, otherwise use its fixed UTC offset. Never substitute your own local timezone for broker time.
2. Copy the one-time token privately.
3. In MT5 select File > Open Data Folder. Copy JournalLabSync.mq5 from this directory into MQL5/Experts.
4. Open MetaEditor (F4), open the EA and compile (F7). Require zero errors.
5. In MT5 Tools > Options > Expert Advisors, allow WebRequest for http://127.0.0.1:3000.
6. Attach the EA to one chart, enter the token and allow algorithmic trading if required by the terminal. The EA contains no order placement functions. Do not enable DLL imports.
7. Check Experts logs and the journal Accounts page. Compare execution count, timestamps, net P&L, fees and open positions against MT5. Test restart, partial exit, reversal, hedge and SL/TP updates.
8. Repeat with a separate running terminal and unique token for each account. Disconnect or rotate tokens in the journal as needed.

## Optional Windows build helper

With the official MetaTrader installation on your PC, open PowerShell in this directory and run `./Build-EA.ps1`. If needed, pass `-MetaEditor` followed by the quoted full path to your installed MetaEditor64.exe. The helper uses a fresh temporary directory, prints the compiler log and reports the EX5 path after a clean build. Copy the compiled file into the demo terminal's MQL5/Experts directory and refresh Navigator. The script leaves existing terminals and EA inputs alone. If script execution is restricted or your compiler log uses different wording, use the F7 steps above.

## Limits

Incremental updates with hourly full reconciliation; 20,000-deal full-history limit; ambiguous DST times rejected; observed SL/TP history can miss changes between snapshots; no separate balance-only adjustments in trade P&L; broker-truncated or corrected history requires manual reconciliation. Reversal fees are allocated pro rata. No compiled EA is included. The CMD source distribution requires Node.js and internet access for initial dependency installation. Never commit tokens or personal trading data.

## Local backups and updates

The launcher enables a SQLite online backup at startup and refreshes journal-latest.db hourly and preserves the first successful snapshot of each UTC day. The Windows launcher defaults to %USERPROFILE%/Downloads/TradingJournalBackups, with a separate subfolder for each installation path. Backups are retained indefinitely; keep them private and periodically copy them to another disk. Close the server before double-clicking Update-Journal.cmd, or use Settings → About on a versioned stable installation (sidebar in v1.0.0). The updater checks stable releases, verifies SHA-256 and package version, builds separately, creates an independent pre-update backup and migrates using a WAL-aware SQLite snapshot. The Windows v1.0.0 → v1.0.1 upgrade was locally verified; future versions still require acceptance testing. The old installation remains intact. Use only one installation at a time; later trades in the new copy will not appear in the old copy. Custom data directories require manual migration. EA updates still require manual copy and compilation.

## Optional account-wide profit closer

**JournalLabTargetClose can close every open position on the selected account, including manual positions and those managed by other EAs.** It is disabled by default. JournalLabSync alone never trades. Verify your firm's rules and test on demo first. This distribution includes source only. MetaEditor compilation and real broker execution have not been verified here.

1. Verify the account's server time, reset and history. Under **Risk management → Today → gear**, save the daily profit target. For a $100 net goal enter 100, even if commissions are $20.
2. Copy both MQ5 files to **MQL5 → Experts**. Compile each with **F7** in MetaEditor and require zero errors. Run one JournalLabSync 1.101 instance with the existing token and `SyncSeconds = 1`. Confirm that history and live P&L match MT5.
3. Attach one JournalLabTargetClose 1.000 instance to a **second chart in the same terminal**. Set `ExpectedLogin`, `ExpectedServer` and `ExpectedCurrency` to the exact broker values. Set `ConfirmedProfitTarget` to the matching cash amount even for a percentage target. Review `MaxDeviationPoints` (default 10 points). Remove the closer before changing settings or accounts.
4. When ready, set `EnableAccountWideClose = true` and allow Algo Trading for this EA and terminal. This can start closing immediately if the target is already met. Check **Auto-close armed** on Today and monitor the Experts log. To stop, remove the closer from its chart. Closing the browser does not disarm it. Already submitted requests can still execute.

The closer checks on chart ticks and a 100 ms timer while connected with trading permission and a matching session refreshed within five seconds. It uses today's buy/sell deal profits, signed commissions, fees and swaps plus full account floating profit, including overnight positions. Separate balance operations are excluded. A $120 gross result minus $20 paid reaches $100 net. Future costs are unknown.

At the first qualifying reading it sends close requests by ticket, retrying remaining positions about once per second while checks pass. Check MT5 until flat. Disconnects, stale sync, closed markets, rejected orders, latency, slippage and exit charges can delay execution or reduce realized profit. A pending close can resume after reconnection during the same session. A hit stays recorded even if realized profit drops. The closer leaves pending orders intact and does not prevent new trades after completion. The loss limit is informational.
