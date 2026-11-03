"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useRef } from "react";

const VISITOR_TRACKED_KEY = "web-cms:visitor-tracked";

/**
 * Tracking is once per visitor per day, not once per browser session: a tab
 * that survives midnight (mobile browsers restore them) must still report the
 * next day's visit. The date is pinned to the site's timezone so the key rolls
 * over at local midnight, matching how the backend buckets `today`.
 */
function trackedKeyFor(date: Date): string {
  const day = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Makassar",
  }).format(date);

  return `${VISITOR_TRACKED_KEY}:${day}`;
}

export function VisitorTracker() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const lastTrackedPath = useRef<string | null>(null);

  useEffect(() => {
    const key = trackedKeyFor(new Date());

    if (window.sessionStorage.getItem(key) === "1") {
      return;
    }

    const query = searchParams.toString();
    const path = query ? `${pathname}?${query}` : pathname;

    if (lastTrackedPath.current === path) {
      return;
    }

    lastTrackedPath.current = path;

    void fetch("/api/visitors", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        path,
        referer: document.referrer || undefined,
      }),
      // A navigating tab can tear the request down; keepalive lets the beacon
      // finish after the page is gone.
      keepalive: true,
    })
      .then((response) => {
        if (!response.ok) {
          throw new Error(`visitor beacon rejected (${response.status})`);
        }

        // Only a recorded visit suppresses the next attempt. A 404 (host
        // without the proxy route), 429, or 502 used to leave the session
        // flagged anyway, silently dropping the rest of the day's visits.
        window.sessionStorage.setItem(key, "1");
      })
      .catch((error) => {
        lastTrackedPath.current = null;

        if (process.env.NODE_ENV === "development") {
          console.debug("Visitor tracking failed", error);
        }
      });
  }, [pathname, searchParams]);

  return null;
}

export default VisitorTracker;
