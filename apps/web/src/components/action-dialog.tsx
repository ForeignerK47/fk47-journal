"use client";
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "./ui/dialog";
import { Button } from "./ui/button";
import { Input } from "./ui/input";

type Options = { text: string; title: string; accept: string; field?: string; info?: boolean };
type Pending = Options & { finish: (answer: string | null) => void };
const Context = createContext<(options: Options, signal: AbortSignal) => Promise<string | null>>(
  async () => null,
);

export function useActions() {
  const ask = useContext(Context);
  const active = useRef<AbortController | null>(null);
  useEffect(() => () => active.current?.abort(), []);
  function request(options: Options) {
    active.current?.abort();
    active.current = new AbortController();
    return ask(options, active.current.signal);
  }
  return {
    confirm: async (text: string, title = "Confirm action", accept = "Confirm") =>
      (await request({ text, title, accept })) !== null,
    input: (text: string, title = "Confirm details", field = "Enter the requested value") =>
      request({ text, title, field, accept: "Continue" }),
    info: async (text: string) => {
      await request({ text, title: "The Journal Lab", accept: "OK", info: true });
    },
  };
}

export function ActionDialogs({ children }: { children: ReactNode }) {
  const [dialog, set] = useState<Pending | null>(null);
  const current = useRef<Pending | null>(null);
  function ask(options: Options, signal: AbortSignal) {
    return new Promise<string | null>((resolve) => {
      if (current.current || signal.aborted) return resolve(null);
      const cancel = () => finish(null);
      function finish(answer: string | null) {
        if (current.current?.finish !== finish) return;
        signal.removeEventListener("abort", cancel);
        current.current = null;
        set(null);
        resolve(answer);
      }
      current.current = { ...options, finish };
      signal.addEventListener("abort", cancel, { once: true });
      set(current.current);
    });
  }
  return (
    <Context.Provider value={ask}>
      {children}
      {dialog && (
        <Dialog
          open
          onOpenChange={(open) => {
            if (!open) dialog.finish(null);
          }}
        >
          <DialogContent className="max-w-md">
            <DialogTitle>{dialog.title}</DialogTitle>
            <DialogDescription className="whitespace-pre-wrap leading-relaxed [overflow-wrap:anywhere]">
              {dialog.text}
            </DialogDescription>
            <form
              className="grid gap-5"
              onSubmit={(event) => {
                event.preventDefault();
                dialog.finish(String(new FormData(event.currentTarget).get("answer") ?? ""));
              }}
            >
              {dialog.field && (
                <label className="grid gap-2 text-sm">
                  {dialog.field}
                  <Input name="answer" required autoComplete="off" />
                </label>
              )}
              <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                {!dialog.info && (
                  <Button
                    size="lg"
                    type="button"
                    variant="outline"
                    onClick={() => dialog.finish(null)}
                  >
                    Cancel
                  </Button>
                )}
                <Button size="lg" type="submit">
                  {dialog.accept}
                </Button>
              </div>
            </form>
          </DialogContent>
        </Dialog>
      )}
    </Context.Provider>
  );
}
