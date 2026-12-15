"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { MARKET_REFRESH_MS } from "@/lib/market/format";

/**
 * Calls `refresh` every minute while the tab is visible, and as soon as it
 * becomes visible again. The page talks to Supabase directly, so watching the
 * market costs no server function calls.
 *
 * Returns `refreshNow`, to refresh at once from a button, and whether that is
 * still running.
 */
export function useMarketRefresh(refresh: () => Promise<void> | void) {
  const latest = useRef(refresh);
  useEffect(() => {
    latest.current = refresh;
  });

  useEffect(() => {
    const run = () => {
      if (document.visibilityState === "visible") void latest.current();
    };
    const timer = window.setInterval(run, MARKET_REFRESH_MS);
    document.addEventListener("visibilitychange", run);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", run);
    };
  }, []);

  const [refreshing, setRefreshing] = useState(false);
  const refreshNow = useCallback(async () => {
    setRefreshing(true);
    try {
      await latest.current();
    } finally {
      setRefreshing(false);
    }
  }, []);
  return { refreshNow, refreshing };
}
