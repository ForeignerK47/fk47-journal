# Changelog

All notable changes to this project are documented here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the project adheres to [Semantic Versioning](https://semver.org/).

## [The Journal Lab v1.3.1](https://github.com/ForeignerK47/the-journal-lab/releases/tag/v1.3.1) — 2026-12-16

- Calculate net gain on closed MT5 EA trades as net P&L divided by the account’s starting balance. Trades, trade details and the daily journal use the same calculation.
- Show lot size in MT5 history and preserve fractional lots in daily totals. Existing trades update without reimporting.

## [The Journal Lab v1.3.0](https://github.com/ForeignerK47/the-journal-lab/releases/tag/v1.3.0) — 2026-12-16

- Request full trade history from each connected MT5 account when Dashboard opens or connectivity returns. Show saved results with a warning while a slow sync completes.
- Select all open positions or expand a selection by symbol. Review changes in the journal before submitting them.
- Apply the higher of the daily and overall drawdown floors for Funded Trader Markets. Reconstruct missed balance peaks when deal history reconciles.
- Upgrade to JournalLabSync 1.202 for history requests during regular EA updates.

## [The Journal Lab v1.2.1](https://github.com/ForeignerK47/the-journal-lab/releases/tag/v1.2.1) — 2026-12-15

- Request full MT5 history after a restart, a sync gap or an unexplained balance or position change. Accounts shows the last full sync and offers **Sync full history**.
- Refresh open trade and performance views when history arrives.
- Reconstruct missed daily resets from reconciled deal cash where possible. Overnight equity still needs verification.

## [The Journal Lab v1.2.0](https://github.com/ForeignerK47/the-journal-lab/releases/tag/v1.2.0) — 2026-12-14

- Create a trading account, prop firm record and expenses together, or link existing accounts without replacing the MT5 connection.
- Track Funded Trader Markets evaluation objectives and estimated payout readiness, including missing data and remaining requirements.
- Keep trading accounts and prop history independently removable with name confirmation. Archive remains available.
- Improve account actions, tracker tabs and form spacing across window sizes and themes.

## [The Journal Lab v1.1.3](https://github.com/ForeignerK47/the-journal-lab/releases/tag/v1.1.3) — 2026-12-14

- Move auto-close to Today settings. Re-enable it explicitly after upgrading to JournalLabSync 1.201 to close positions at either enabled daily limit.
- Add commission-aware break-even stops, combined cash targets for same-direction positions in one symbol, signed distances and shorter identifiers.
- Align position buttons and bulk actions across window sizes and both themes.

## [The Journal Lab v1.1.2](https://github.com/ForeignerK47/the-journal-lab/releases/tag/v1.1.2) — 2026-12-14

- Update in place with a verified recovery snapshot and build rollback. Existing installations need the new updater script once.
- Combine synchronization and position management in JournalLabSync 1.200. Remove the old separate closer.
- Add daily auto-close control, full and partial closes, selected position closes and same-symbol TP/SL edits. Verify on demo before enabling trading.

## [The Journal Lab v1.1.1](https://github.com/ForeignerK47/the-journal-lab/releases/tag/v1.1.1) — 2026-12-14

- Show one signed net P&L in Today alongside commissions paid, win rate and closed trade count.
- Adapt risk cards and position details to the available window width.
- Add commission paid per open position. Recompile JournalLabSync 1.101 to separate deal commissions from swaps and fees.
- Include live open P&L in both daily milestones. Show a checkmark when the daily net profit target is reached.
- Add an optional [MT5 profit closer](bridges/mt5/README.md#optional-account-wide-profit-closer) for all account positions. Disabled by default. Test on demo first.

## [The Journal Lab v1.1.0](https://github.com/ForeignerK47/the-journal-lab/releases/tag/v1.1.0) — 2026-12-14

- Reissued v1.1.0 with four draggable Risk management cards for the account overview, Today, open positions and account rules.
- Track consistency and the estimated profit still needed. Set personal daily targets from the gear on Today.
- Configure static, intraday trailing and end-of-day trailing loss limits, a profit-triggered balance floor and minimum trading days.
- See [Risk management](docs/risk-management.md) for calculation details. The read-only JournalLabSync EA version 1.100 is unchanged from the first v1.1.0 package.
- Already using the original v1.1.0? Follow the [same-version installation steps](docs/windows-installation.md#replacing-the-original-v110). Earlier versions can update normally.

## [The Journal Lab v1.0.4](https://github.com/ForeignerK47/the-journal-lab/releases/tag/v1.0.4) — 2026-12-13

- Fix a Windows install and update failure on Node.js 25 and 26. The navigation tests now store preferences in their own simulated browser.
- Add Windows validation on Node.js 26 alongside the existing Windows and Ubuntu checks on Node.js 24.

## [The Journal Lab v1.0.3](https://github.com/ForeignerK47/the-journal-lab/releases/tag/v1.0.3) — 2026-12-13

- Fix lingering navigation labels when opening or closing the navigation menu or following a link.
- Group privacy and theme controls at the bottom of the sidebar. Highlight the selected sun or moon icon.
- Bundle Rethink Sans and Instrument Serif locally. Use Rethink Sans in review exports and retain Noto Sans as a PDF fallback for unsupported characters.

## [The Journal Lab v1.0.2](https://github.com/ForeignerK47/the-journal-lab/releases/tag/v1.0.2) — 2026-12-13

- Check MT5 account isolation without loading history on heartbeats. Handle invalid broker times and fractional closes consistently.
- Show backup failures, retry them automatically and report retained installation folders.
- Preserve failed update attempts separately and restart the original journal on in-app updater failure.
- Patch framework and test dependencies and limit error details returned to clients.
- Display local sync times with a time zone, identify development builds and correct singular labels.
- See the [audit and release checklist](docs/v1.0.2-audit.md) for validation limits.

## [Unreleased]

### Added

- Customize the dashboard by dragging, hiding or restoring cards and saving named layouts. Open the navigation menu in narrower desktop windows.
- Privacy mode that masks monetary values across the app while keeping counts, ratios and chart shapes
- Markdown notes with formatting toolbar, reusable templates, exact trade links, and image/PDF attachments on trades, days and notebook notes
- Advanced report filters, comparison groups, a two-way cross-analysis matrix, and additional breakdowns (asset class, month, entry/exit hour, position size, planned/realized R)
- Playbook rule checklists per trade with adherence rates and followed-vs-broken performance
- Routines with weekday schedules and completion history; a missed-opportunity log kept out of trading metrics
- PDF and PNG review exports; JSON export now includes folders, templates, rule assessments, routines and defaults
- Configurable breakeven tolerance, default fees, and default stop/target distances per account and symbol
- Importers: MetaTrader 5 deal reports and TradingView strategy exports
- Importers: XTB xStation `.xlsx` account workbooks, with closed positions, open holdings and later closes of those holdings (contributed by @zahei, [#42](https://github.com/LuxAlgo/trade-journal/issues/42))
- Importers: Hyperliquid trade history CSV exports, with HIP-3 markets under the same symbols as broker sync. Imported into a synced Hyperliquid account, the file adds only the history older than broker sync reaches ([#53](https://github.com/LuxAlgo/trade-journal/issues/53))
- Broker sync: Binance USDⓈ-M futures ([#30](https://github.com/LuxAlgo/trade-journal/issues/30)). A Binance connection now also reads futures balances, positions and the last three months of fills, as futures trades. Fees paid in BNB are converted at that hour's BNB/USDT price. In hedge mode, a long and a short held at once on one symbol stay separate trades. A fill that closes a position opened before Binance's history is skipped, or kept only for the part the history covers, and reported. Spot fills are not read yet, and a quarterly contract held to delivery stays open, because delivery leaves no fill.
- Realized R accounts for contract multipliers and scaled entries
- Optional historical market data connections (London Strategic Edge, Alpaca, OANDA, Binance, Coinbase, or your own candle CSV) with estimated MAE/MFE and candle replay on closed trades
- Prop firm tracker: evaluation and reset costs, refunds, payout requests, receipts, cash ROI, renewals, attachments, CSV import and export
- Calendar insights, rolling performance trends, and a trade explorer scatter in Reports
- Light mode, a collapsible sidebar, and friendlier AI setup and error notices
- OpenAI-compatible AI provider for local or third-party models (Ollama, LM Studio, OpenRouter and others), and documented `ANTHROPIC_BASE_URL` / `OPENAI_BASE_URL` gateway support (proposed by @fiandev in [#19](https://github.com/LuxAlgo/trade-journal/pull/19))

### Changed

- Data loads render as React transitions, so a tab change paints progressively instead of freezing while every card and chart mounts at once
- The development server runs on Turbopack, roughly halving first-visit compile times when switching tabs in `pnpm dev`
- Removed the gradient accent bar and gradient Edge Score number; the active nav item and the score now use the solid brand blue
- Trade pages chart recorded fills only and never contact a data provider on open; market candles load only from a data source you choose
- Gross profit and gross loss now include every closed trade, so trades labeled breakeven by a tolerance still count; the Edge Score version is bumped to 2
- Reports and dashboard aggregation reuse daily totals and equity for large histories; charts load only the components they use
- Executions are validated and written together with their recomputed trades in one transaction
- Node 22 or newer is required (already required by the AI dependencies)

### Fixed

- The intraday cumulative net P&L chart on a day's journal page labels times in your display timezone, as the trades on that day are. Previously its times were in UTC ([#61](https://github.com/LuxAlgo/trade-journal/issues/61)).
- Webull sync imports trade history ([#28](https://github.com/LuxAlgo/trade-journal/issues/28), proposed by @anthony-som in [#29](https://github.com/LuxAlgo/trade-journal/pull/29)). A fill that closes a position opened before Webull's roughly one year of history is skipped, or kept only for the part the history covers, and reported, instead of showing a position that never existed. An option that expired while held closes at 0 at the 4pm New York expiry, and Webull's option contract sizes are saved as multipliers unless you set one. Later syncs only ask for orders from 30 days before the previous sync onward.
- Broker sync and IBKR Flex XML uploads keep every fill when an order fills in identical pieces (same symbol, side, size, price and time). Previously the later pieces were dropped as duplicates, so volume, fees and P&L were under-counted and a closed position could stay open, as with a closed Hyperliquid short ([#50](https://github.com/LuxAlgo/trade-journal/issues/50), [#52](https://github.com/LuxAlgo/trade-journal/issues/52)). Fills already stored keep their identity; the next sync adds the missing pieces that are still in the broker's history. IBKR sync now skips order, closed-lot and summary rows in the Flex statement, as file uploads already did, so they are no longer stored as extra fills.
- IBKR Flex Query XML statements can be uploaded on Import → File upload, and their times are read in the statement timezone, as broker sync does. Previously an XML upload was not recognized and could not be imported, so the Default import timezone never applied ([#16](https://github.com/LuxAlgo/trade-journal/issues/16)).
- Password protection now verifies the session signature on every API route. Previously, when `JOURNAL_PASSWORD` was set, any request carrying a cookie of the right name was accepted, so a forged cookie could read the journal.

## [0.1.0] - 2026-09-03

Initial public release.

### Added

- Round-trip engine: flat-to-flat position cycles from raw fills, FIFO/LIFO/weighted-average matching, partial fills, position flips, futures multipliers, rebuild-stable annotation keys (`@luxalgo/journal-core`)
- Analytics: P&L, win and day-win rates, profit factor, expectancy, R multiples, streaks, drawdown and recovery, profit concentration, calendar and bucket aggregations, the open Edge Score
- Statement importers with auto-detection for 12 formats, one-click TradeZella/Tradervue migration with exact P&L reconciliation, and a column mapper for anything else (`@luxalgo/journal-importers`)
- Web app: dashboard, P&L calendar, daily journal with voice dictation, trades table, trade pages with charting, notebook, playbooks, reports
- Broker sync via `@luxalgo/broker-sdk` with credentials encrypted at rest
- Optional AI reflection (bring your own Anthropic API key): session recaps, trade critiques, ask-your-journal
- Docker deployment, optional password auth, full JSON/CSV export
