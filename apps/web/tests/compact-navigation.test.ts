/// <reference types="vitest/jsdom" />
// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import { ThemeProvider } from "../src/components/theme";
import { PrivacyProvider } from "../src/components/privacy";
import { THEME_KEY } from "../src/lib/theme";
import { PRIVACY_KEY } from "../src/lib/privacy-preference";
import { Shell } from "../src/components/shell";
import { TooltipProvider } from "../src/components/ui/tooltip";

vi.mock("next/navigation", () => ({
  usePathname: () => "/",
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock("next/link", () => ({ default: "a" }));
vi.mock("../src/components/page-transition", () => ({ PageTransition: () => null }));

it.each(["close button", "menu link", "theme and privacy controls"])(
  "restores focus without sticky tooltips after using compact navigation via %s",
  async (action) => {
    // Node can expose a missing or file-backed localStorage. Keep preferences in this test's DOM.
    vi.stubGlobal("localStorage", jsdom.window.localStorage);
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    vi.stubGlobal("matchMedia", () => ({ addEventListener() {}, removeEventListener() {} }));
    const container = document.body.appendChild(document.createElement("div"));
    const root = createRoot(container);
    try {
      await act(async () =>
        root.render(
          createElement(TooltipProvider, {
            children: createElement(ThemeProvider, {
              children: createElement(PrivacyProvider, {
                children: createElement(Shell, { children: null }),
              }),
            }),
          }),
        ),
      );
      const open = container.querySelector<HTMLButtonElement>('[aria-label="Open navigation"]')!;
      expect(container.querySelectorAll("header button")).toHaveLength(1);
      await act(async () => open.click());
      const close = document.querySelector<HTMLButtonElement>('[aria-label="Close navigation"]')!;
      expect(document.activeElement).toBe(close);
      expect(document.querySelector('[role="tooltip"]')).toBeNull();

      if (action === "theme and privacy controls") {
        const drawer = document.querySelector('[role="dialog"]')!;
        const group = drawer.querySelector('[aria-label="Theme"]')!;
        expect(group.textContent).toBe("");
        const light = group.querySelector<HTMLButtonElement>('[aria-label="Light mode"]')!;
        const dark = group.querySelector<HTMLButtonElement>('[aria-label="Dark mode"]')!;
        for (const mode of ["dark", "dark", "light"]) {
          await act(async () => (mode === "light" ? light : dark).click());
          expect(dark.getAttribute("aria-pressed")).toBe(String(mode === "dark"));
          expect(light.getAttribute("aria-pressed")).toBe(String(mode === "light"));
          expect(document.documentElement.classList.contains("dark")).toBe(mode === "dark");
          expect(localStorage.getItem(THEME_KEY)).toBe(mode);
          expect(
            container
              .querySelector('aside [aria-label="Theme"] [aria-pressed="true"]')
              ?.getAttribute("aria-label"),
          ).toBe(mode === "light" ? "Light mode" : "Dark mode");
        }
        const privacy = drawer.querySelector<HTMLButtonElement>('[aria-label="Privacy mode off"]')!;
        await act(async () => privacy.click());
        expect(privacy.getAttribute("aria-pressed")).toBe("true");
        expect(localStorage.getItem(PRIVACY_KEY)).toBe("true");
      }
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
      localStorage.removeItem(THEME_KEY);
      localStorage.removeItem(PRIVACY_KEY);
      document.documentElement.classList.remove("dark");
      vi.unstubAllGlobals();
    }
  },
);
