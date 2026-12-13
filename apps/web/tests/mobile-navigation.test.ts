// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import { Shell } from "../src/components/shell";
import { TooltipProvider } from "../src/components/ui/tooltip";

vi.mock("next/navigation", () => ({
  usePathname: () => "/",
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock("next/link", () => ({ default: "a" }));
vi.mock("../src/components/theme", () => ({ ThemeToggle: () => null }));
vi.mock("../src/components/privacy", () => ({ PrivacyToggle: () => null }));
vi.mock("../src/components/page-transition", () => ({ PageTransition: () => null }));

it.each(["close button", "menu link"])(
  "restores focus without sticky tooltips after using a mobile %s",
  async (action) => {
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    vi.stubGlobal("matchMedia", () => ({ addEventListener() {}, removeEventListener() {} }));
    const container = document.body.appendChild(document.createElement("div"));
    const root = createRoot(container);
    try {
      await act(async () =>
        root.render(
          createElement(TooltipProvider, {
            children: createElement(Shell, { children: null }),
          }),
        ),
      );
      const open = container.querySelector<HTMLButtonElement>('[aria-label="Open navigation"]')!;
      await act(async () => open.click());
      const close = document.querySelector<HTMLButtonElement>('[aria-label="Close navigation"]')!;
      expect(document.activeElement).toBe(close);
      expect(document.querySelector('[role="tooltip"]')).toBeNull();

      if (action === "menu link") {
        const link = document.querySelector<HTMLAnchorElement>(
          '[role="dialog"] a[href="/calendar"]',
        )!;
        link.addEventListener("click", (event) => event.preventDefault());
        await act(async () => link.click());
      } else {
        await act(async () => close.click());
      }
      // Radix restores focus on the next tick after unmounting the dialog.
      await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, 0));
      });
      expect(document.activeElement).toBe(open);
      expect(document.querySelector('[role="tooltip"]')).toBeNull();
    } finally {
      await act(async () => root.unmount());
      container.remove();
      vi.unstubAllGlobals();
    }
  },
);
