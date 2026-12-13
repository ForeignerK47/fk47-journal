// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { it, expect, vi } from "vitest";
import { BackupNotice } from "../src/components/backup-notice";
it("shows a failed backup until a successful status refresh and reports retained copies", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.useFakeTimers();
  const container = document.createElement("div");
  const root = createRoot(container);
  let state = "failed";
  vi.stubGlobal("fetch", async () => ({
    ok: true,
    json: async () => ({ state, dailyCopies: 12, otherFolders: 2 }),
  }));
  try {
    await act(async () => root.render(createElement(BackupNotice)));
    expect(container.querySelector('[role="alert"]')?.textContent).toContain(
      "Automatic backup failed",
    );
    state = "verified";
    await act(async () => {
      await vi.advanceTimersByTimeAsync(60000);
    });
    expect(container.querySelector('[role="alert"]')).toBeNull();
    await act(async () => root.render(createElement(BackupNotice, { details: true })));
    expect(container.textContent).toContain("Daily copies in this installation: 12");
    expect(container.textContent).toContain("Other installation folders: 2");
  } finally {
    await act(async () => root.unmount());
    vi.useRealTimers();
    vi.unstubAllGlobals();
  }
});
