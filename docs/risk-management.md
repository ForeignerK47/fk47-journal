# Risk management

Choose a connected MT5 account in **Risk management**. Keep the journal and terminal running. The [unified EA](../bridges/mt5/README.md) version 1.202 supplies current prices, floating P&L and projected trade results. Older versions can leave fields blank.

For phase and payout tracking, [link the account and choose its FTM plan](prop-firms.md#linked-trading-accounts).

## Account totals and positions

Balance and equity come from the account snapshot. Open P&L uses the broker's floating profit. Overall P&L equals balance minus starting balance. Deposits, payouts and other balance adjustments can change this figure.

Each position shows its symbol, lots, entry and current prices, TP, SL, projected P&L at each level, commissions paid and current P&L. Projections are signed estimates from entry. A stop protecting a profit can show a positive value. Execution prices and fees can change the result. A dash means a level or reading is unavailable. If the feed goes stale, the page marks the last snapshot and hides current quotes and projections.

### Commissions paid

Compile JournalLabSync 1.202 and reload it with your existing connection token. The first full sync fills in the breakdown on matching historical deals. Today adds commission charges on buy and sell executions within the trading day, including entries still open. Each open position shows all recorded commission charges for its MT5 position identifier, including partial exits and earlier days. These totals can differ.

Only charges from `DEAL_COMMISSION` count. Swaps, other fees, rebates and standalone account adjustments are excluded. The display does not subtract commissions again from net P&L. A dash indicates missing deal data. Verify against the broker history.

## Today and personal milestones

Drag the six-dot handle on a card to move it. With the handle focused, press Space, use the arrow keys and press Space again. Each account remembers its card order in this browser.

Select the gear beside the date on **Today** to set your personal profit target and loss limit. Choose account currency or a percentage of starting balance, then select **Save targets**.

Both remaining amounts use live net P&L. Today adds this session's buy and sell deal results including signed commissions, fees and swaps to full open P&L, including overnight positions. It excludes balance adjustments. With +80 net, a 300 profit target is 220 away and a 200 loss limit is 280 away. Win rate uses closed trades only. Zero disables a milestone.

At the profit target a checkmark replaces the progress bar. Verify any remaining positions in MT5. Once flat, Today shows “Come back tomorrow” until reset. The checkmark records reaching the target even if exit costs reduce the final result.

The [unified EA](../bridges/mt5/README.md#position-controls) can submit close requests. It closes all open positions regardless of origin. Execution time and final proceeds are not guaranteed. The Today loss limit can trigger automatic closing. Account rule limits remain informational.

## Edit account rules

Select **Edit rules**. Starting balance is shared with Accounts. Choose an amount in account currency or a percentage of starting balance for the profit target and loss limits. Saving converts these limits to cash. Switching units converts the values in the form. Zero turns off a limit.

- **Profit target** tracks overall P&L.
- **Daily and overall loss limits** compare current equity with a floor. Static daily uses the reset reference minus the allowance. New accounts use the balance observed in the midnight reset minute in the broker zone or UTC. A missed reset can leave this figure unavailable. Static overall uses starting balance minus the allowance.
- **Intraday trailing** uses the highest observed equity, less the allowance. The daily peak starts again at reset and includes the reset reference when available. The overall peak carries forward across resets.
- **EOD trailing** uses the highest observed prior closing balance or starting balance, whichever is greater, less the respective allowance. The last sample before a reset approximates the close. Previously configured overall trailing caps still apply. Missing snapshots can hide a peak or change the closing reference.
- **Lock after profit target** starts with the static overall floor. Enter the profit trigger and the absolute locked balance in account currency. With a 25,000 starting balance and a 1,000 trigger, a recorded balance of 26,000 activates the lock. A floor set to 25,100 then stays there even if the balance falls. Floating profit alone cannot activate it. Only recorded balances count.
- **Consistency rule** shows the best day's net closed profit divided by total net closed profit beside Overall P&L. The percentage is undefined until total profit is positive. The additional profit estimate divides the best day by the cap as a fraction and subtracts total net profit. It assumes the best day stays unchanged. A larger best day increases the required profit. With no positive day yet, there is no fixed estimate.
- **Minimum trading days** counts each distinct trading day once. Trade placement counts the opening day of a recorded trade, including one still open. Net gain counts days whose total net closed profit reaches the required percentage of starting balance. For example, 0.5% of 25,000 requires 125. Closes are grouped by the account's reset time.

Save rules separately for each account. Calculations depend on synchronized history. Check your firm's rules and broker records before relying on the figures. The unified EA can submit close and level modification requests.

## Position actions

Use JournalLabSync 1.202. Under Today → gear, check auto-close and save to apply both daily limits. Check the saved state after upgrading. Verify trading permissions in MT5. The dot indicates the saved setting. Wait for MT5 confirmation before relying on it.

Select two or more positions in one symbol and direction to enter a combined TP or SL in account currency. Enter positive magnitudes. Blank leaves a level unchanged. Shared prices reflect lot-weighted entries, tick values and paid commissions. BE moves a single stop to cover paid commissions if market price permits. For partially closed positions these calculations use the remaining volume and all recorded commissions on that identifier, excluding realized results. Tick rounding, currency conversion, swap, future charges and slippage can change actual results. Check MT5 for individual rejections.

Signed distances use conventional FX pips (ten points for three or five decimals) and the minimum tick for other instruments. Short IDs show only the final two digits. Verify full identifiers in the confirmation.

## Selecting positions

Choose **Select all** to include all open positions in the selected account. Select one or more positions in the same symbol to reveal **Select all** for that symbol when more matches exist. New positions stay unselected. Changed or closed positions drop out. Actions accept up to 30 positions at once. Check the selection, enter values in the dialog and choose **Review**. Cancel to return to the editor or confirm to send the request. Check the resulting positions in MT5.
