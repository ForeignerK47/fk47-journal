"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { Moon, Sun } from "lucide-react";
import { THEME_KEY, themePreference, type Theme } from "@/lib/theme";
import { cn } from "@/lib/utils";

const ThemeContext = createContext({
  theme: "dark" as Theme,
  ready: false,
  select: (_theme: Theme) => {},
});

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setTheme] = useState<Theme>("dark");
  const [ready, setReady] = useState(false);
  const [error, setError] = useState("");
  const apply = (next: Theme) => {
    document.documentElement.classList.toggle("dark", next === "dark");
    setTheme(next);
  };
  useEffect(() => {
    // Read the pre-paint result, including its storage-unavailable fallback.
    setTheme(document.documentElement.classList.contains("dark") ? "dark" : "light");
    setReady(true);
    const sync = (event: StorageEvent) => {
      if (event.key === THEME_KEY || event.key === null) {
        apply(themePreference(event.newValue));
        setError("");
      }
    };
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, []);
  const select = (next: Theme) => {
    apply(next);
    try {
      localStorage.setItem(THEME_KEY, next);
      setError("");
    } catch {
      setError("Appearance changed, but your browser could not save it for next time.");
    }
  };
  return (
    <ThemeContext.Provider value={{ theme, ready, select }}>
      {children}
      {error && (
        <p
          role="status"
          className="fixed bottom-4 right-4 z-50 max-w-[calc(100vw-32px)] rounded-lg border bg-popover px-4 py-3 text-sm text-popover-foreground shadow-lg"
        >
          {error}
        </p>
      )}
    </ThemeContext.Provider>
  );
}

export function ThemeSwitch({ vertical = false }: { vertical?: boolean }) {
  const { theme, ready, select } = useContext(ThemeContext);
  return (
    <div
      role="group"
      aria-label="Theme"
      className={cn(
        "relative flex items-center gap-1.5 rounded-md border border-input bg-background p-0.5 shadow-sm after:absolute after:bg-border",
        vertical
          ? "w-9 flex-col after:top-1/2 after:h-px after:w-5"
          : "h-10 w-full after:left-1/2 after:h-5 after:w-px lg:h-8",
      )}
    >
      {(["light", "dark"] as const).map((mode) => {
        const Icon = mode === "light" ? Sun : Moon;
        return (
          <button
            key={mode}
            type="button"
            aria-label={mode === "light" ? "Light mode" : "Dark mode"}
            aria-pressed={theme === mode}
            disabled={!ready}
            onClick={() => select(mode)}
            className={cn(
              "grid place-items-center rounded-sm text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring aria-pressed:bg-primary aria-pressed:text-primary-foreground",
              vertical ? "h-8 w-full" : "h-full flex-1",
            )}
          >
            <Icon aria-hidden="true" className="size-4" />
          </button>
        );
      })}
    </div>
  );
}
