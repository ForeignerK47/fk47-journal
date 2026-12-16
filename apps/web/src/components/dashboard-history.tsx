"use client";

import { useEffect, useState, type ReactNode } from "react";
import { LoaderCircle, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";

export function DashboardHistory({ children }: { children: ReactNode }) {
  const [state, setState] = useState<"checking" | "syncing" | "waiting" | "ready">("checking");
  const [attempt, retry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    let timer: ReturnType<typeof setTimeout>;
    let busy = false,
      requested = false;
    const fallback = setTimeout(() => setState("waiting"), 12000);
    async function check() {
      if (busy || signal.aborted) return;
      busy = true;
      clearTimeout(timer);
      try {
        const response = await fetch("/api/mt5-connections" + (requested ? "?history=1" : ""), {
          signal,
          cache: "no-store",
          ...(requested
            ? {}
            : {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ action: "dashboard-history" }),
              }),
        });
        if (!response.ok) throw Error();
        const { pending } = await response.json();
        if (signal.aborted) return;
        if (!Number.isInteger(pending)) throw Error();
        requested = true;
        if (!pending) {
          clearTimeout(fallback);
          setState("ready");
          return;
        }
        setState((old) => (old === "checking" ? "syncing" : old));
        timer = setTimeout(check, 1000);
      } catch {
        if (!signal.aborted) {
          setState("waiting");
          timer = setTimeout(check, 4000);
        }
      } finally {
        busy = false;
      }
    }
    void check();
    return () => {
      controller.abort();
      clearTimeout(timer);
      clearTimeout(fallback);
    };
  }, [attempt]);
  useEffect(() => {
    const online = () => {
      setState("checking");
      retry((n) => n + 1);
    };
    window.addEventListener("online", online);
    return () => window.removeEventListener("online", online);
  }, []);
  if (state === "checking" || state === "syncing")
    return (
      <div
        role="status"
        className="grid min-h-[45vh] place-content-center justify-items-center gap-3 px-5 text-center"
      >
        <LoaderCircle
          aria-hidden
          className="size-6 animate-spin text-primary motion-reduce:animate-none"
        />
        <h2 className="font-semibold">
          {state === "checking" ? "Checking accounts…" : "Syncing full MT5 history…"}
        </h2>
        {state === "syncing" && (
          <p className="text-sm text-muted-foreground">
            Waiting for MT5 to send all deals. Keep the terminal connected.
          </p>
        )}
      </div>
    );
  return (
    <>
      {state === "waiting" && (
        <div
          role="status"
          className="mx-4 mt-4 flex flex-wrap items-center gap-3 rounded-lg border bg-card p-3 text-sm"
        >
          <span className="min-w-0 flex-1">
            Full history sync is pending. Totals may be incomplete. Check MT5 and JournalLabSync
            1.202.
          </span>
          <Button
            variant="outline"
            onClick={() => {
              setState("checking");
              retry((n) => n + 1);
            }}
          >
            <RefreshCw aria-hidden className="size-4" />
            Retry
          </Button>
        </div>
      )}
      {children}
    </>
  );
}
