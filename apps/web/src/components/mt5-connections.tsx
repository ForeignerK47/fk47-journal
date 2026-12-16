"use client";
import { useActions } from "@/components/action-dialog";
import { fmtSyncTime } from "@/lib/utils";
import { useEffect, useState } from "react";
import { postJson, useApi } from "@/lib/use-api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
type Connection = {
  accountId: string;
  name: string;
  login: string;
  server: string;
  fullSync: number | null;
  lastSyncAt: string | null;
  archivedAt: string | null;
  levels?: { id: string; symbol: string; sl: number; tp: number; observedAt: string }[];
};
export function Mt5Connections({ onChange }: { onChange: () => void }) {
  const actions = useActions();
  const {
    data,
    refresh,
    error: readError,
  } = useApi<{ connections: Connection[] }>("/api/mt5-connections");
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => {
      setNow(Date.now());
      refresh();
    }, 5000);
    return () => clearInterval(timer);
  }, [refresh]);
  const [adding, toggle] = useState(false);
  const [token, setToken] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({
    name: "",
    login: "",
    server: "",
    currency: "USD",
    offset: "",
    zone: "",
  });
  async function act(body: Record<string, unknown>) {
    setBusy(true);
    setError("");
    setToken("");
    try {
      const result = await postJson<{ token?: string }>("/api/mt5-connections", body);
      setToken(result.token ?? "");
      if (body.action === "create") {
        toggle(false);
        setForm({ name: "", login: "", server: "", currency: "USD", offset: "", zone: "" });
      }
      refresh();
      onChange();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Connection failed");
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="m-4 space-y-3 rounded-lg border p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-semibold">MetaTrader 5 automatic sync</h2>
        <Button size="sm" variant="outline" onClick={() => toggle(!adding)}>
          {adding ? "Cancel" : "+ Personal MT5 account"}
        </Button>
      </div>
      {adding && (
        <>
          <p className="text-sm text-muted-foreground">
            Create a dedicated account, then paste its token into The Journal Lab MT5 EA
            (JournalLabSync.mq5). Confirm your broker server time offset before connecting.
          </p>
          <form
            className="grid gap-2 sm:grid-cols-2"
            onSubmit={(e) => {
              e.preventDefault();
              void act({ ...form, action: "create", offset: Number(form.offset) });
            }}
          >
            {(["name", "login", "server", "currency", "offset", "zone"] as const).map((key) => (
              <label key={key} className="text-sm">
                {
                  {
                    name: "Account name",
                    login: "MT5 account number",
                    server: "MT5 server",
                    currency: "Account currency",
                    offset: "Broker UTC offset (minutes)",
                    zone: "Broker IANA timezone (optional)",
                  }[key]
                }
                <Input
                  required={key !== "zone"}
                  value={form[key]}
                  onChange={(e) => setForm({ ...form, [key]: e.target.value })}
                />
              </label>
            ))}
            <Button type="submit" disabled={busy}>
              Create MT5 connection
            </Button>
          </form>
        </>
      )}
      {readError && <p role="alert">Unable to refresh MT5 status: {readError}</p>}
      {error && <p role="alert">{error}</p>}
      {token && (
        <div className="space-y-2">
          <p>Copy this token now. It cannot be retrieved later.</p>
          <Input readOnly value={token} />
          <Button onClick={() => void navigator.clipboard.writeText(token)}>Copy token</Button>
          <Button variant="outline" onClick={() => setToken("")}>
            Hide token
          </Button>
        </div>
      )}
      {data?.connections.map((c) => (
        <div key={c.accountId} className="flex flex-wrap items-center gap-2 border-t pt-2">
          <div className="min-w-0 basis-full [overflow-wrap:anywhere]">
            <p>
              {c.name} · {c.login} · {c.server}
            </p>
            <p className="text-xs">
              {c.archivedAt
                ? "Archived"
                : c.lastSyncAt
                  ? (now - Date.parse(c.lastSyncAt) < 30000
                      ? "Connected"
                      : now - Date.parse(c.lastSyncAt) < 120000
                        ? "Sync delayed"
                        : "Offline") +
                    " · Last sync: " +
                    fmtSyncTime(c.lastSyncAt)
                  : "Waiting for first sync"}
            </p>
            {!c.archivedAt && (
              <p className="text-xs text-muted-foreground" role="status">
                {c.fullSync
                  ? "Last full history sync · " + fmtSyncTime(new Date(c.fullSync).toISOString())
                  : "Waiting for full history from MT5"}
              </p>
            )}
          </div>
          <details className="w-full">
            <summary>Observed SL/TP history (latest 100)</summary>
            {c.levels?.map((p, i) => (
              <p key={i} className="text-xs">
                {fmtSyncTime(p.observedAt)} · {p.symbol} · #{p.id} · SL {p.sl || "unset"} · TP{" "}
                {p.tp || "unset"}
              </p>
            ))}
          </details>
          {!c.archivedAt && (
            <Button
              variant="outline"
              disabled={busy || !c.fullSync}
              onClick={() => void act({ action: "resync", accountId: c.accountId })}
            >
              Sync full history
            </Button>
          )}
          <Button
            variant="outline"
            disabled={busy}
            onClick={async () => {
              if (await actions.confirm("Replace the EA token?"))
                void act({ action: "rotate", accountId: c.accountId });
            }}
          >
            Rotate token
          </Button>
          <Button
            variant="outline"
            disabled={busy}
            onClick={async () => {
              if (await actions.confirm("Disconnect MT5? Saved trades remain."))
                void act({ action: "revoke", accountId: c.accountId });
            }}
          >
            Disconnect
          </Button>
        </div>
      ))}
    </section>
  );
}
