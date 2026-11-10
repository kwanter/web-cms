"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";

import type { FocusEvent } from "react";

// External-system subscriptions for the playback gates. Each snapshot is
// conservative (motion blocked) whenever the source is unavailable, so an
// unknown environment never starts autoplay, and hydration reads the server
// snapshot before the first client check.

const subscribeNever = () => () => {};
const getClientMounted = () => true;
const getServerBlocked = () => true;

function getSystemMediaQuery(): MediaQueryList | null {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return null;
  // A throwaway query list is fine here: only `.matches` is read, and the
  // subscription keeps its own reference for listener lifecycle.
  return window.matchMedia("(prefers-reduced-motion: reduce)");
}

function subscribeSystemReduce(onChange: () => void) {
  const media = getSystemMediaQuery();
  if (!media) return subscribeNever;
  media.addEventListener("change", onChange);
  return () => media.removeEventListener("change", onChange);
}

function getSystemReduceSnapshot(): boolean {
  return getSystemMediaQuery()?.matches ?? true;
}

function subscribeSiteReduce(onChange: () => void) {
  if (typeof document === "undefined" || !document.body) return subscribeNever;
  const observer = new MutationObserver(onChange);
  observer.observe(document.body, { attributes: true, attributeFilter: ["data-motion"] });
  return () => observer.disconnect();
}

function getSiteReduceSnapshot(): boolean {
  if (typeof document === "undefined") return true;
  return document.body?.dataset.motion === "reduce";
}

function subscribeDocumentVisibility(onChange: () => void) {
  document.addEventListener("visibilitychange", onChange);
  return () => document.removeEventListener("visibilitychange", onChange);
}

function getDocumentVisibleSnapshot(): boolean {
  return typeof document !== "undefined" && document.visibilityState !== "hidden";
}

/**
 * Autoplay playback governor for the public homepage slider (Packet 3C).
 *
 * The timer runs only while every gate is open at once: autoplay configured,
 * two or more usable items, mounted with known motion preferences, neither
 * the system `prefers-reduced-motion` setting nor the live
 * `document.body.dataset.motion === "reduce"` value, a visible document, no
 * pointer hover, no focus inside the slider, and no explicit pause. Motion
 * sources unavailable at runtime (no `matchMedia`, no body) read as reduce,
 * and the server snapshots read as reduce, so no server render or
 * pre-preference timer ever starts.
 *
 * Temporary blockers (hover, focus, visibility) are tracked independently:
 * clearing one may not resume while another still holds. The explicit pause
 * is separate and persists across blocker cycles until Resume is activated.
 * Resuming while focus stays inside records intent only; the timer starts
 * once focus leaves, so an autoplay tick can never unmount focused content.
 *
 * System preference changes arrive through `matchMedia` listeners, site
 * preference changes through a body `MutationObserver` filtered to
 * `data-motion`, visibility through `visibilitychange`; every subscription
 * is removed on unmount. The advancing callback is read through a ref on
 * each tick, so a reorder or removal is honored without restarting timers
 * for unrelated renders.
 */
export type HomepageSliderPlaybackOptions = {
  enabled: boolean;
  intervalMs: number;
  count: number;
  onAdvance: () => void;
};

export type HomepageSliderPlayback = {
  /** Pause/resume renders only when autoplay is configured and motion preferences allow it. */
  canPauseResume: boolean;
  /** The explicit pause state; temporary blockers never change the button. */
  explicitlyPaused: boolean;
  pause: () => void;
  resume: () => void;
  /** Manual navigation (previous, next, indicators) sets the explicit pause. */
  markManualNavigation: () => void;
  sectionHandlers: {
    onMouseEnter: () => void;
    onMouseLeave: () => void;
    onFocus: (event: FocusEvent<HTMLElement>) => void;
    onBlur: (event: FocusEvent<HTMLElement>) => void;
  };
};

export function useHomepageSliderPlayback({
  enabled,
  intervalMs,
  count,
  onAdvance,
}: HomepageSliderPlaybackOptions): HomepageSliderPlayback {
  const mounted = useSyncExternalStore(subscribeNever, getClientMounted, getServerBlocked);
  const systemReduce = useSyncExternalStore(
    subscribeSystemReduce,
    getSystemReduceSnapshot,
    getServerBlocked,
  );
  const siteReduce = useSyncExternalStore(
    subscribeSiteReduce,
    getSiteReduceSnapshot,
    getServerBlocked,
  );
  const documentVisible = useSyncExternalStore(
    subscribeDocumentVisibility,
    getDocumentVisibleSnapshot,
    // The document may be hidden while it was server-rendered: conservative.
    () => false,
  );
  const [hovering, setHovering] = useState(false);
  const [focusWithin, setFocusWithin] = useState(false);
  const [explicitPaused, setExplicitPaused] = useState(false);

  // A slider that disappears cannot fire pointerleave or blur, so a blocker
  // set just before it vanished would outlive it and keep autoplay off when
  // slides come back. Clear them while there is nothing to play. Reset during
  // render (the pattern the slider itself uses) so the stale blocker never
  // reaches a paint or an effect.
  if (count < 2 && (hovering || focusWithin)) {
    setHovering(false);
    setFocusWithin(false);
  }

  // The tick callback always reads the latest identity through a ref, so the
  // interval never closes over a stale item collection.
  const advanceRef = useRef(onAdvance);
  useEffect(() => {
    advanceRef.current = onAdvance;
  });

  const running =
    mounted &&
    enabled &&
    count >= 2 &&
    intervalMs > 0 &&
    !systemReduce &&
    !siteReduce &&
    documentVisible &&
    !hovering &&
    !focusWithin &&
    !explicitPaused;

  useEffect(() => {
    if (!running) return;
    const timer = setInterval(() => advanceRef.current(), intervalMs);
    return () => clearInterval(timer);
  }, [running, intervalMs, count]);

  // React's onFocus bubbles from focusin, so target is the newly focused
  // element inside the section: any focus event arriving here means focus is
  // within. Only blur inspects relatedTarget containment, so moving focus
  // between internal controls never reports a transient "left" state.
  const handleFocus = useCallback(() => setFocusWithin(true), []);

  const handleBlur = useCallback((event: FocusEvent<HTMLElement>) => {
    const related = event.relatedTarget;
    setFocusWithin(related instanceof Node && event.currentTarget.contains(related));
  }, []);

  return useMemo(
    () => ({
      canPauseResume:
        mounted && enabled && count >= 2 && intervalMs > 0 && !systemReduce && !siteReduce,
      explicitlyPaused: explicitPaused,
      pause: () => setExplicitPaused(true),
      resume: () => setExplicitPaused(false),
      markManualNavigation: () => setExplicitPaused(true),
      sectionHandlers: {
        onMouseEnter: () => setHovering(true),
        onMouseLeave: () => setHovering(false),
        onFocus: handleFocus,
        onBlur: handleBlur,
      },
    }),
    [mounted, enabled, count, intervalMs, systemReduce, siteReduce, explicitPaused, handleFocus, handleBlur],
  );
}
