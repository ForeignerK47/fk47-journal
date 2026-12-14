# Risk management

Choose a connected MT5 account in **Risk management**. Keep the journal and terminal running. The [read-only EA](../bridges/mt5/README.md) version 1.100 supplies current prices, floating P&L and projected trade results. Older versions can leave fields blank.

## Account totals and positions

Balance and equity come from the account snapshot. Open P&L uses the broker's floating profit. Overall P&L equals balance minus starting balance. Deposits, payouts and other balance adjustments can change this figure.

Each position shows its symbol, lots, entry and current prices, TP, SL, projected P&L at each level and current P&L. Projections are signed estimates from entry. A stop protecting a profit can show a positive value. Execution prices and fees can change the result. A dash means a level or reading is unavailable. If the feed goes stale, the page marks the last snapshot and hides current quotes and projections.

## Edit account rules

Select **Edit rules**. Starting balance is shared with Accounts. Choose an amount in account currency or a percentage of starting balance for the profit target and loss limits. Saving converts these limits to cash. Switching units converts the values in the form. Zero turns off a limit.

- **Profit target** tracks overall P&L.
- **Daily loss limit** uses equity against the reset reference less the allowance. New accounts default to the balance at midnight in the configured broker zone or UTC. A missing reset reading leaves the remaining amount unavailable.
- **Max loss limit** uses starting balance less the allowance by default. Previously configured trailing rules, reset times and overrides remain in effect.
- **Consistency rule** limits the best day's net closed profit as a percentage of total net closed profit. The share is undefined until total profit is positive.
- **Minimum trading days** counts each distinct trading day once. Trade placement counts the opening day of a recorded trade, including one still open. Net gain counts days whose total net closed profit reaches the required percentage of starting balance. For example, 0.5% of 25,000 requires 125. Closes are grouped by the account's reset time.

Save rules separately for each account. Calculations depend on synchronized history. Check your firm's rules and broker records before relying on the figures. The journal cannot enforce limits or submit orders.
