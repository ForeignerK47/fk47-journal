"use client";
import { useActions } from "@/components/action-dialog";

import { Suspense, useState } from "react";
import { Archive, ArchiveRestore, Plus, RefreshCw, Trash2 } from "lucide-react";
import { Mt5Connections } from "@/components/mt5-connections";
import { AccountCreateForm } from "@/components/account-create-form";
import { FilterBar } from "@/components/filter-bar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { postJson, useApi } from "@/lib/use-api";
import { fmtCount, fmtMoney, fmtSyncTime } from "@/lib/utils";
import { MonetaryValue, MonetaryField } from "@/components/privacy";

import { PropFirmModal, type PropModal } from "@/components/prop-firm-forms";
import { label, propMoney, type PropData } from "@/lib/prop-firms";
import { plans } from "@/lib/ftm";
interface AccountRow {
  id: string;
  name: string;
  broker: string;
  kind: "sync" | "import" | "manual";
  currency: string;
  initialBalance: number;
  profitCalcMethod: "fifo" | "lifo" | "wavg";
  autoSync: boolean;
  lastSyncAt: string | null;
  archivedAt: string | null;
  connected: boolean;
  snapshot: { equity: number; balance?: number; positions: unknown[] } | null;
}

export default function AccountsPage() {
  return (
    <Suspense>
      <Accounts />
    </Suspense>
  );
}

function Accounts() {
  const actions = useActions();
  const { data, refresh } = useApi<{ accounts: AccountRow[] }>("/api/accounts");
  const { data: prop, refresh: reload, error: propError } = useApi<PropData>("/api/prop-firms");
  const [modal, open] = useState<PropModal | null>(null);
  const [version, bump] = useState(0);
  function update() {
    reload();
    refresh();
    bump((x) => x + 1);
  }
  const [syncing, setSyncing] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  const action = async <T = unknown,>(id: string, body: Record<string, unknown>) => {
    const result = await postJson<T>(`/api/accounts/${id}/actions`, body);
    refresh();
    return result;
  };

  const sync = async (id: string) => {
    setSyncing(id);
    try {
      const { sync: outcome } = await action<{
        sync: { inserted: number; skipped: number; skippedReasons: string[] };
      }>(id, { action: "sync" });
      if (outcome.skipped > 0)
        await actions.info(
          `Sync finished with ${outcome.inserted} new fills. ${outcome.skipped} broker record(s) were skipped: ${outcome.skippedReasons.join(" ")}`,
        );
    } catch (error) {
      await actions.info(error instanceof Error ? error.message : "Sync failed");
    } finally {
      setSyncing(null);
    }
  };

  return (
    <div className="firm-workspace">
      <FilterBar
        title="Accounts"
        actions={
          <div className="account-actions flex gap-2 flex-wrap">
            <Button size="sm" variant="outline" onClick={() => setCreating(true)}>
              Personal account
            </Button>
            <Button
              size="sm"
              disabled={!prop}
              onClick={() => open({ kind: "account", create: true })}
            >
              <Plus />
              New prop account
            </Button>
          </div>
        }
      />
      {propError && <p role="alert">{propError}</p>}
      {modal && prop && (
        <PropFirmModal modal={modal} data={prop} close={() => open(null)} refresh={update} />
      )}
      <Mt5Connections key={version} onChange={refresh} />
      <Dialog open={creating} onOpenChange={setCreating}>
        <DialogContent className="firm-dialog sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Personal account</DialogTitle>
            <DialogDescription>
              Create an account for manual trades or file imports.
            </DialogDescription>
          </DialogHeader>
          <AccountCreateForm
            showTitle={false}
            onCreated={() => {
              refresh();
              setCreating(false);
            }}
          />
        </DialogContent>
      </Dialog>
      <div className="grid gap-3 p-4 md:grid-cols-2">
        {data?.accounts.length === 0 && (
          <p className="col-span-full py-16 text-center text-sm text-muted-foreground">
            No accounts yet — use New prop account or Personal account to create your first one.
          </p>
        )}
        {data?.accounts.map((account) => (
          <Card key={account.id} className={account.archivedAt ? "opacity-60" : undefined}>
            <CardHeader className="flex-row flex-wrap items-center justify-between gap-2">
              <CardTitle className="min-w-0 flex-1 text-base font-semibold normal-case tracking-normal text-foreground">
                <span className="block break-words">{account.name}</span>
                <Badge variant="secondary" className="mt-1.5 mr-2">
                  {account.kind}
                </Badge>
                {account.broker && (
                  <span className="text-xs font-normal text-muted-foreground">
                    {account.broker}
                  </span>
                )}
              </CardTitle>
              <div className="ml-auto flex shrink-0 items-center gap-1">
                {account.kind === "sync" && (
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8"
                    disabled={syncing === account.id}
                    onClick={() => void sync(account.id)}
                    title="Sync now"
                  >
                    <RefreshCw className={syncing === account.id ? "animate-spin" : undefined} />
                  </Button>
                )}
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8"
                  title={account.archivedAt ? "Unarchive" : "Archive"}
                  onClick={() =>
                    void action(account.id, {
                      action: account.archivedAt ? "unarchive" : "archive",
                    })
                  }
                >
                  {account.archivedAt ? <ArchiveRestore /> : <Archive />}
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8 text-muted-foreground hover:text-destructive"
                  title="Delete journal account permanently"
                  aria-label="Delete journal account permanently"
                  onClick={async () => {
                    const confirm = await actions.input(
                      "Permanently delete all journal trades, trade attachments, history and MT5 access? Prop records and backups stay. This does not close broker positions. Type " +
                        account.name +
                        " to confirm.",
                      "Permanent deletion",
                      "Account name",
                    );
                    if (confirm !== account.name) return;
                    try {
                      await postJson(`/api/accounts/${account.id}`, { confirm }, "DELETE");
                      update();
                    } catch (e) {
                      await actions.info((e as Error).message);
                    }
                  }}
                >
                  <Trash2 />
                </Button>
              </div>
            </CardHeader>
            <CardContent className="space-y-3">
              {prop?.accounts
                .filter((p) => p.journalAccountId === account.id)
                .map((p) => {
                  const paid = prop.entries
                    .filter((x) => x.accountId === p.id && !x.voided && x.kind === "expense")
                    .reduce((s, e) => s + e.amountMinor, 0);
                  return (
                    <section
                      key={p.id}
                      className="rounded-lg border p-3 space-y-2 text-sm [overflow-wrap:anywhere]"
                    >
                      <strong>
                        {p.firm} · {p.profile ? plans[p.profile.plan] : p.name}
                      </strong>
                      <p className="text-muted-foreground">
                        {p.program === "verification" ? "Phase 2" : label(p.program)} ·{" "}
                        {p.archived ? "Archived" : label(p.status)} · Expenses{" "}
                        <MonetaryValue>{propMoney(paid, p.currency)}</MonetaryValue>
                      </p>
                      <div className="account-row-actions flex flex-wrap gap-2">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => open({ kind: "account", account: p })}
                        >
                          Edit prop details
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => open({ kind: "entry", type: "expense", accountId: p.id })}
                        >
                          Add expense
                        </Button>
                        {(p.program.includes("funded") || p.program === "live") && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => open({ kind: "entry", type: "payout", accountId: p.id })}
                          >
                            Track payout
                          </Button>
                        )}
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => open({ kind: "detail", type: "account", id: p.id })}
                        >
                          Details
                        </Button>
                        {p.status !== "active" && (
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => open({ kind: "account", parent: p, create: true })}
                          >
                            Next attempt / phase
                          </Button>
                        )}
                      </div>
                    </section>
                  );
                })}
              {prop &&
                !prop.accounts.some(
                  (p) => p.journalAccountId === account.id && p.status === "active" && !p.archived,
                ) && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => open({ kind: "account", link: account })}
                  >
                    Link prop firm
                  </Button>
                )}
              {prop?.accounts.some(
                (x) => !x.journalAccountId && !x.archived && x.status === "active",
              ) && (
                <select
                  className="block max-w-full border rounded-md bg-background p-2 text-sm"
                  aria-label="Link existing prop record"
                  value=""
                  onChange={(e) => {
                    const p = prop.accounts.find((x) => x.id === e.target.value);
                    if (p) open({ kind: "account", account: p, link: account });
                  }}
                >
                  <option value="">Link existing prop record…</option>
                  {prop.accounts
                    .filter((x) => !x.journalAccountId && !x.archived && x.status === "active")
                    .map((x) => (
                      <option key={x.id} value={x.id}>
                        {x.firm} · {x.name}
                      </option>
                    ))}
                </select>
              )}
              {account.snapshot && (
                <div className="text-sm">
                  {account.snapshot.balance !== undefined && (
                    <div>
                      Broker balance:{" "}
                      <MonetaryValue>{fmtMoney(account.snapshot.balance)}</MonetaryValue>
                    </div>
                  )}
                  Broker equity:{" "}
                  <span className="tnum font-medium">
                    <MonetaryValue>{fmtMoney(account.snapshot.equity)}</MonetaryValue>
                  </span>
                  <span className="ml-2 text-xs text-muted-foreground">
                    {fmtCount(account.snapshot.positions.length, "open position")} · Snapshot
                    updated {fmtSyncTime(account.lastSyncAt)}
                  </span>
                </div>
              )}
              <div className="grid grid-cols-1 items-end gap-3 sm:grid-cols-2">
                <div className="min-w-0">
                  <label className="mb-1 block text-xs text-muted-foreground">
                    Initial balance (anchors drawdown %)
                  </label>
                  <MonetaryField>
                    <Input
                      defaultValue={account.initialBalance || ""}
                      placeholder="0"
                      inputMode="decimal"
                      onBlur={async (event) => {
                        const value = Number(event.target.value || 0);
                        if (value !== account.initialBalance) {
                          await postJson(
                            `/api/accounts/${account.id}`,
                            { initialBalance: value },
                            "PATCH",
                          );
                          refresh();
                        }
                      }}
                    />
                  </MonetaryField>
                </div>
                <div className="min-w-0">
                  <label className="mb-1 block text-xs text-muted-foreground">
                    Profit calculation
                  </label>
                  <Select
                    value={account.profitCalcMethod}
                    onValueChange={async (value) => {
                      await postJson(
                        `/api/accounts/${account.id}`,
                        { profitCalcMethod: value },
                        "PATCH",
                      );
                      refresh();
                    }}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="fifo">FIFO</SelectItem>
                      <SelectItem value="lifo">LIFO</SelectItem>
                      <SelectItem value="wavg">Weighted average</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div className="account-row-actions flex flex-wrap gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={async () => {
                    if (
                      await actions.confirm(
                        `Clear ALL trades from "${account.name}"? The account stays.`,
                      )
                    ) {
                      await action(account.id, { action: "clear" });
                    }
                  }}
                >
                  Clear trades
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={async () => {
                    const others = data.accounts.filter((candidate) => candidate.id !== account.id);
                    if (others.length === 0)
                      return await actions.info("No other account to transfer into.");
                    const target = await actions.input(
                      `Transfer all data into which account?\n${others.map((candidate, index) => `${index + 1}. ${candidate.name}`).join("\n")}\n\nEnter a number:`,
                    );
                    const chosen = others[Number(target) - 1];
                    if (chosen) {
                      try {
                        await action(account.id, { action: "transfer", toAccountId: chosen.id });
                      } catch (error) {
                        await actions.info(
                          error instanceof Error ? error.message : "Transfer failed",
                        );
                      }
                    }
                  }}
                >
                  Transfer data
                </Button>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
