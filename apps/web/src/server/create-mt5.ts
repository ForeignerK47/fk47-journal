import { brokerFormatter } from "./mt5-time";
import { db, accounts } from "@/db";
import { requireValue } from "./api";
import { newId, nowIso } from "./ids";
import { mt5Bindings, saveMt5Binding } from "./mt5-connections";
export function createMt5(b: Record<string, unknown>, initialBalance = 0) {
  requireValue(
    b.action === "create" &&
      typeof b.name === "string" &&
      b.name.trim().length > 0 &&
      b.name.length <= 100 &&
      typeof b.login === "string" &&
      /^\d{1,20}$/.test(b.login) &&
      typeof b.server === "string" &&
      b.server.trim().length > 0 &&
      b.server.length <= 100 &&
      typeof b.currency === "string" &&
      /^[A-Z]{3}$/.test(b.currency) &&
      typeof b.offset === "number" &&
      Number.isInteger(b.offset) &&
      Math.abs(b.offset) <= 840,
    "Invalid connection details.",
  );
  requireValue(
    !mt5Bindings().some((x) => x.login === b.login && x.server === b.server),
    "Account already connected.",
  );
  if (b.zone != null && b.zone !== "") {
    requireValue(typeof b.zone === "string" && b.zone.length <= 100, "Invalid timezone.");
    brokerFormatter(b.zone);
  }
  const accountId = newId();
  const { name, currency, login, server, zone } = b;
  const offset = Number(b.offset);
  const token = db.transaction(() => {
    db.insert(accounts)
      .values({
        id: accountId,
        name: name.trim(),
        initialBalance,
        kind: "import",
        broker: "MT5 EA",
        currency,
        createdAt: nowIso(),
      })
      .run();
    return saveMt5Binding({
      accountId,
      login,
      server,
      offset,
      zone: (typeof zone === "string" && zone) || undefined,
    });
  });
  return { accountId, token };
}
