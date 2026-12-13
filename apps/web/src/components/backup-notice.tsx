"use client";
import { useEffect, useState } from "react";
import type { BackupStatus } from "@/db/backup";
export function BackupNotice({ details = false }: { details?: boolean }) {
  const [status, setStatus] = useState<BackupStatus>();
  useEffect(() => {
    const controller = new AbortController();
    async function refresh() {
      try {
        const response = await fetch("/api/backup-status", {
          cache: "no-store",
          signal: controller.signal,
        });
        if (response.ok) setStatus(await response.json());
      } catch {
        /* Keep any previous warning during a server restart. */
      }
    }
    void refresh();
    const timer = setInterval(refresh, 60000);
    return () => {
      clearInterval(timer);
      controller.abort();
    };
  }, []);
  if (!details)
    return status?.state === "failed" ? (
      <p role="alert" className="border border-destructive p-3 text-sm">
        Automatic backup failed. Check free space and folder permissions. Retrying in five minutes.
      </p>
    ) : null;
  return (
    <div className="space-y-1 text-sm">
      <p>Automatic backup: {status?.state ?? "status unavailable"}</p>
      {status?.lastVerified && (
        <p>Last verified this session: {new Date(status.lastVerified).toLocaleString()}</p>
      )}
      {status?.dailyCopies !== undefined && (
        <p>Daily copies in this installation: {status.dailyCopies}</p>
      )}
      {!!status?.otherFolders && (
        <p>
          Other installation folders: {status.otherFolders}. Verify and archive older copies before
          removing any folders.
        </p>
      )}
    </div>
  );
}
