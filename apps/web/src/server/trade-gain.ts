import { eq } from "drizzle-orm";
import { accounts, db } from "@/db";

// MT5 supplies lots and account-currency P&L. Lot count times quote price
// is not an investment value. Keep the account basis independent of filters.
export function mt5Gains() {
  const balances = new Map(
    db
      .select({ id: accounts.id, balance: accounts.initialBalance })
      .from(accounts)
      .where(eq(accounts.broker, "MT5 EA"))
      .all()
      .map((a) => [a.id, a.balance]),
  );
  return (row: { accountId: string; netPnl: number; status: string }) => {
    const balance = balances.get(row.accountId);
    if (balance === undefined) return {};
    const ratio = row.netPnl / balance;
    return {
      mt5Gain:
        row.status !== "open" && balance > 0 && Number.isFinite(balance) && Number.isFinite(ratio)
          ? ratio
          : null,
    };
  };
}
