"use client";

import { startTransition, useCallback, useEffect, useState, useRef } from "react";
import { watchHistory } from "./history-watch";
import { acquireJson } from "./api-request";

export interface ApiState<T> {
  data: T | null;
  error: string | null;
  loading: boolean;
  refresh: () => void;
}

/** Deduplicate concurrent reads and cancel requests when their last consumer leaves. */
export const useApi = <T>(url: string | null): ApiState<T> => {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState<boolean>(Boolean(url));
  const [tick, setTick] = useState(0);
  const inFlight = useRef<Promise<unknown> | null>(null);
  const [dataUrl, setDataUrl] = useState(url);

  useEffect(() => {
    if (!url) {
      setData(null);
      setError(null);
      setLoading(false);
      setDataUrl(null);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setError(null);
    const request = acquireJson<T>(url);
    inFlight.current = request.promise;
    request.promise
      .then((body) => {
        if (cancelled) return;
        // Render fresh data as a transition so React yields to the browser mid-render
        // instead of blocking the main thread for the whole page.
        startTransition(() => {
          setData(body);
          setDataUrl(url);
          setError(null);
          setLoading(false);
        });
      })
      .catch((cause: unknown) => {
        if (!cancelled) {
          setError(cause instanceof Error ? cause.message : "Network error");
          setData(null);
          setDataUrl(url);
          setLoading(false);
        }
      });
    return () => {
      inFlight.current = null;
      cancelled = true;
      request.release();
    };
  }, [url, tick]);

  const refresh = useCallback(() => setTick((value) => value + 1), []);
  useEffect(() => {
    if (
      url &&
      /^\/api\/(stats|accounts|trades|calendar|analysis|journal|workspace\/progress)(?:[?\/]|$)/.test(
        url,
      )
    ) {
      // Let a read started before the commit finish so deduplication cannot
      // attach the refresh to the very same stale request.
      let active = true;
      const unsubscribe = watchHistory(() => {
        const pending = inFlight.current;
        const invalidate = () => {
          if (active && inFlight.current === pending) refresh();
        };
        if (pending) void pending.then(invalidate, invalidate);
        else invalidate();
      });
      return () => {
        active = false;
        unsubscribe();
      };
    }
  }, [url, refresh]);
  const current = dataUrl === url;
  return {
    data: current ? data : null,
    error: current ? error : null,
    loading: Boolean(url) && (!current || loading),
    refresh,
  };
};

export const postJson = async <T = unknown>(
  url: string,
  body: unknown,
  method: "POST" | "PATCH" | "PUT" | "DELETE" = "POST",
): Promise<T> => {
  const response = await fetch(url, {
    method,
    headers: { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = (await response.json()) as T & { error?: string };
  if (!response.ok) throw new Error(data.error ?? `Request failed (${response.status})`);
  return data;
};
