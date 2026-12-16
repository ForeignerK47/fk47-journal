"use client";
import { useActions } from "@/components/action-dialog";
import { useApi } from "@/lib/use-api";
import { useEffect, useRef, useState } from "react";
import { Button } from "./ui/button";
type Version = { current: string | null; latest: string; available: boolean; supported: boolean };
export function JournalUpdate() {
  const actions = useActions();
  const { data: build } = useApi<{ label: string }>("/api/journal-update?local=1");
  const [version, setVersion] = useState<Version | null>(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const inFlight = useRef(false);
  async function run(update: boolean) {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    try {
      const response = await fetch(
        "/api/journal-update",
        update
          ? {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ revision: version?.latest }),
            }
          : { cache: "no-store" },
      );
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Update request failed");
      if (update)
        setMessage("Update queued. Follow the CMD window; the original installation is retained.");
      else {
        setVersion(data);
        setMessage(
          !data.supported
            ? data.current
              ? "For automatic updates, open Start-Journal.cmd on Windows."
              : "Automatic updates require a versioned stable release. This build can only check for updates."
            : data.available
              ? "Stable update available."
              : "Up to date.",
        );
      }
    } catch (error) {
      if (!update) setVersion(null);
      setMessage(error instanceof Error ? error.message : "Update failed");
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }
  useEffect(() => {
    void run(false);
  }, []);
  return (
    <div className="space-y-1">
      {(build?.label || version?.current) && <p>Installed: {build?.label ?? version?.current}</p>}
      {version?.latest && <p>Latest stable: {version.latest}</p>}
      <Button variant="outline" size="sm" disabled={busy} onClick={() => void run(false)}>
        {busy ? "Please wait…" : "Check for updates"}
      </Button>
      {version?.available && version.supported && (
        <Button
          size="sm"
          disabled={busy}
          onClick={async () => {
            if (
              await actions.confirm(
                "Install the stable update? The journal will stop temporarily and retain your original installation.",
              )
            )
              void run(true);
          }}
        >
          Install update
        </Button>
      )}
      {message && <p role="status">{message}</p>}
    </div>
  );
}
