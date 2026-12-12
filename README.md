# FK47 Journal

<img src="apps/web/public/fk47.svg" width="64" alt="FK47 Journal logo" />

Independent, local-first trading journal with read-only MetaTrader 5 synchronization. Based on [LuxAlgo's original Trade Journal](https://github.com/LuxAlgo/trade-journal), under the MIT license. Not affiliated with or endorsed by LuxAlgo.

## Windows quick start

1. Install Node.js LTS (22 or newer) from https://nodejs.org/ and reopen your terminal.
2. Download the CMD ZIP and matching SHA-256 file from [Releases](https://github.com/ForeignerK47/trade-journal/releases). If no stable release exists, wait for publication.
3. Verify the ZIP with `Get-FileHash -Algorithm SHA256 .\TradeJournal-CMD.zip` and compare with the checksum file.
4. Extract the ZIP into a new folder. Never extract over an existing installation.
5. Double-click Install-Journal.cmd. It installs pinned dependencies, tests and builds the application.
6. Open http://127.0.0.1:3000. For subsequent sessions use Start-Journal.cmd.
7. Follow the [MT5 setup guide](bridges/mt5/README.md).

No EXE installer, Python bridge, or administrator access is intended for normal journal operation. Internet access is required for installation and update checks.

## Features

MT5 history and account snapshots, trade analytics, calendar, journal, playbooks, prop firm tracking, manual and file imports, and local SQLite storage. MT5 synchronization does not place orders. Other inherited integrations remain available where supported.

## Updates and backups

Use Check for updates in the sidebar. Stable releases only; the updater verifies the ZIP checksum and creates a separate installation with a consistent SQLite snapshot. Keep the old folder until the new journal is verified. Do not run both installations simultaneously. Older unversioned installations require a manual migration.

Automatic daily backups are stored under Downloads/TradingJournalBackups in installation-specific subfolders. The first successful snapshot of each UTC day is retained. Keep an additional independent copy; backups on the same disk do not protect against disk failure.

See [installation and troubleshooting](docs/windows-installation.md).

## Development

Node.js 22+, pnpm 11.0.8. Run `pnpm install --frozen-lockfile`, `pnpm test`, `pnpm typecheck`, and `pnpm build`. Windows CMD installation is the supported end-user path for this fork.

## License

[MIT](LICENSE). Original upstream copyright and [trademark policy](TRADEMARKS.md) retained. FK47 Journal is an independent fork. Not investment advice.
