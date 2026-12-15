import { createMt5 } from "@/server/create-mt5";

import { mt5Levels } from "@/server/mt5-levels";
import { eq } from "drizzle-orm";
import { accounts, db } from "@/db";
import { handler, ok, requireValue } from "@/server/api";

import { mt5Bindings, saveMt5Binding, revokeMt5Binding } from "@/server/mt5-connections";
export const GET = handler((request: Request) => {
  if (request && new URL(request.url).searchParams.has("revision")) {
    return ok(
      db.$client
        .prepare(
          "SELECT account,revision FROM risk_state WHERE revision IS NOT NULL ORDER BY account",
        )
        .all(),
    );
  }
  return ok({
    connections: mt5Bindings().flatMap(({ hash, ...b }) => {
      const a = db.select().from(accounts).where(eq(accounts.id, b.accountId)).get();
      return a
        ? [
            {
              ...b,
              fullSync:
                (
                  db.$client
                    .prepare("SELECT full_sync FROM risk_state WHERE account=?")
                    .get(a.id) as { full_sync: number | null } | undefined
                )?.full_sync ?? null,
              name: a.name,
              lastSyncAt: a.lastSyncAt,
              archivedAt: a.archivedAt,
              levels: mt5Levels(a.id).history.slice(-100).reverse(),
            },
          ]
        : [];
    }),
  });
});
export const POST = handler(async (request: Request) => {
  // Browser-only management: prevent cross-origin form submissions.
  requireValue(
    (request.headers.get("origin") === new URL(request.url).origin ||
      (request.headers.get("origin") === "http://127.0.0.1:3000" &&
        request.headers.get("host") === "127.0.0.1:3000" &&
        request.headers.get("sec-fetch-site") === "same-origin")) &&
      request.headers.get("content-type")?.startsWith("application/json"),
    "Same-origin JSON required.",
  );
  const b = await request.json().catch(() => null);
  requireValue(b && typeof b === "object", "Invalid connection details.");
  if (b.action === "revoke") {
    requireValue(typeof b.accountId === "string", "Account required.");
    revokeMt5Binding(b.accountId);
    return ok({ revoked: true });
  }
  if (b.action === "resync") {
    requireValue(
      mt5Bindings().some((x) => x.accountId === b.accountId),
      "Connection not found.",
    );
    db.$client.prepare("UPDATE risk_state SET full_sync=NULL WHERE account=?").run(b.accountId);
    return ok({ pending: true });
  }
  if (b.action === "rotate") {
    const old = mt5Bindings().find((x) => x.accountId === b.accountId);
    requireValue(old, "Connection not found.");
    return ok({ token: saveMt5Binding(old) });
  }
  return ok(createMt5(b));
});
