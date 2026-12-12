# MT5 EA integration (development preview)

Do not use with a production prop account until the EA compiles, the journal builds, reconciliation tests pass, and the firm confirms passive EAs are permitted.

## Local setup
Create a new dedicated import account in the journal with the same currency as MT5. Do not mix statement imports or manual fills into it. Obtain its journal account ID from the account API. Configure the journal server environment (never commit secrets):

- MT5_SYNC_TOKEN: randomly generated secret, at least 32 characters
- MT5_SYNC_ACCOUNT_ID: dedicated journal account ID
- MT5_SYNC_LOGIN: MT5 account number as text
- MT5_SYNC_SERVER: exact MT5 server name
- MT5_SYNC_OFFSET_MINUTES: broker timestamp offset from UTC, in minutes

Restart the server. Bind it to loopback or restrict access with a firewall. In MetaEditor compile LuxJournalSync.mq5 and attach to one chart. In MT5 Options > Expert Advisors allow WebRequest for http://127.0.0.1:3000. Enter the matching token in the EA settings. Never share the token or commit it.

The EA reads all available buy/sell deals, sends on a trade event at the next timer tick, and reconciles every minute. It does not send orders. HTTP failures retry on later timer ticks. The server rejects inconsistent or incomplete position histories and changed previously imported deals.

## Current limitations
One account binding per server, 20,000 deal limit, full-history uploads, fixed broker UTC offset (not suitable for history spanning changing DST offsets without further work), no balance-only adjustments, no live equity or SL/TP snapshots, no UI setup wizard. Fees on reversal deals are allocated by the existing engine pro rata. Asset classification and contract multipliers for R analytics are not inferred. Existing imported history must remain in a separate account. No compilation or live account validation has been performed.

Before release verify exact deal timestamps against statements, hedge positions, reversals, partial exits, duplicate retries, incorrect tokens, incomplete history, account mismatch, and net P&L against the broker.
