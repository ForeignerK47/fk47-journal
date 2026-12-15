// One lightweight poll per active tab. Heartbeats do not invalidate trade history.
const subscribers = new Set<() => void>();
let stop: (() => void) | undefined;

export function watchHistory(refresh: () => void) {
  subscribers.add(refresh);
  if (!stop) {
    let revision: string | undefined;
    let timer: ReturnType<typeof setTimeout>;
    const controller = new AbortController();
    let busy = false;
    async function poll() {
      if (busy || controller.signal.aborted || document.hidden) return;
      busy = true;
      try {
        const response = await fetch("/api/mt5-connections?revision=1", {
          signal: controller.signal,
          cache: "no-store",
        });
        if (!response.ok) throw Error();
        const next = await response.text();
        if (controller.signal.aborted) return;
        // Cover a commit between the initial page request and this first read.
        if (revision !== next && (revision !== undefined || next !== "[]"))
          subscribers.forEach((fn) => fn());
        revision = next;
      } catch {
        revision = "";
      } finally {
        busy = false;
        if (!controller.signal.aborted) timer = setTimeout(poll, 2000);
      }
    }
    function resume() {
      clearTimeout(timer);
      if (!document.hidden) void poll();
    }
    document.addEventListener("visibilitychange", resume);
    void poll();
    stop = () => {
      document.removeEventListener("visibilitychange", resume);
      controller.abort();
      clearTimeout(timer);
      stop = undefined;
    };
  }
  return () => {
    subscribers.delete(refresh);
    if (!subscribers.size) stop?.();
  };
}
