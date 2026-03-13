"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useRef } from "react";

export function VisitorTracker() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const lastTrackedPath = useRef<string | null>(null);

  useEffect(() => {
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
    }).catch((error) => {
      console.error("Visitor tracking failed", error);
    });
  }, [pathname, searchParams]);

  return null;
}
