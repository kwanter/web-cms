"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useRef } from "react";

const VISITOR_TRACKED_KEY = "web-cms:visitor-tracked";

export function VisitorTracker() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const lastTrackedPath = useRef<string | null>(null);

  useEffect(() => {
    if (window.sessionStorage.getItem(VISITOR_TRACKED_KEY) === "1") {
      return;
    }

    const query = searchParams.toString();
    const path = query ? `${pathname}?${query}` : pathname;

    if (lastTrackedPath.current === path) {
      return;
    }

    lastTrackedPath.current = path;
    window.sessionStorage.setItem(VISITOR_TRACKED_KEY, "1");

    void fetch("/api/visitors", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        path,
        referer: document.referrer || undefined,
      }),
    }).catch((error) => {
      window.sessionStorage.removeItem(VISITOR_TRACKED_KEY);

      if (process.env.NODE_ENV === "development") {
        console.debug("Visitor tracking failed", error);
      }
    });
  }, [pathname, searchParams]);

  return null;
}

export default VisitorTracker;
