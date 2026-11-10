"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

/**
 * Keeps an open status page current.
 *
 * `/status` renders on the server with a 30-second ISR interval, which only
 * refreshes what the *next* request receives: a reader who leaves the tab open
 * sees the numbers frozen at load time, while the page tells them the data
 * updates every 30 seconds. This re-requests the server render on the same
 * cadence so that sentence is true.
 *
 * A hidden tab is skipped — nobody is reading it, and a court site should not
 * poll for background tabs. Returning to the tab refreshes immediately so the
 * reader never looks at stale numbers after switching away.
 */
export function StatusAutoRefresh({ intervalMs = 30_000 }: { intervalMs?: number }) {
  const router = useRouter();

  useEffect(() => {
    const refreshIfVisible = () => {
      if (document.visibilityState === "visible") {
        router.refresh();
      }
    };

    const timer = window.setInterval(refreshIfVisible, intervalMs);
    document.addEventListener("visibilitychange", refreshIfVisible);

    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refreshIfVisible);
    };
  }, [router, intervalMs]);

  return null;
}
