# MT5 EA integration (development preview)

Do not use on a production prop account until the journal builds, tests pass, EA compiles, and your firm permits passive EAs.

Run the journal locally, bound to loopback or protected by a firewall. Set a journal password if accessible beyond your PC. On Accounts, create a MetaTrader 5 connection with the exact account login, server, currency and broker UTC offset in minutes. Copy the one-time token. Each connection creates a dedicated import account. Compile LuxJournalSync.mq5 in MetaEditor, allow http://127.0.0.1:3000 in MT5 WebRequest settings, and attach the EA to one chart per terminal with the matching token. Multiple accounts require separate running terminals. Never commit tokens. Rotate or disconnect tokens in Accounts.

The EA uploads available buy/sell history on trade events and every minute, retries failures, and does not place orders. The backend checks position history, account identity, ticket ordering and previously stored facts. Do not mix manual or statement imports into an EA account.

Limitations: 20,000 deals per account, full-history uploads, fixed broker UTC offset (history spanning DST changes needs further work), no automatic corrections or recovery from broker-truncated history, no balance-only adjustments, live equity or SL/TP snapshots. Fees on reversals are allocated pro rata. Asset classification and R multipliers are not inferred. Disconnection preserves trades; reconnecting by creating a new connection creates a new journal account. No live validation yet.

Run pnpm test and pnpm typecheck before release; compare broker statements, partial exits, hedge positions, reversals, duplicate retries, account mismatch and net P&L. Compile the EA separately in MetaEditor.
