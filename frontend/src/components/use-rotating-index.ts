"use client";

import { useCallback, useState } from "react";

/**
 * Index selection for a rotating collection — no timer.
 *
 * Autoplay deliberately lives elsewhere: `useHomepageSliderPlayback` owns the
 * interval and the gates that make it safe (visibility, reduced motion, hover,
 * focus, explicit pause). This helper used to accept an `intervalMs`, which let
 * two callers start an ungated interval that kept rotating in a hidden tab and
 * under `prefers-reduced-motion`. The parameter is gone so that cannot come
 * back by accident.
 *
 * Manual-only callers (personnel, YouTube) keep using this as-is.
 */
export function useRotatingIndex(length: number) {
  const [activeIndex, setActiveIndex] = useState(0);
  const safeIndex = length <= 0 ? 0 : activeIndex % length;

  const goTo = useCallback((index: number) => {
    setActiveIndex(index);
  }, []);

  const goNext = useCallback(() => {
    setActiveIndex((current) => {
      if (length <= 0) return 0;
      return (current + 1) % length;
    });
  }, [length]);

  const goPrevious = useCallback(() => {
    setActiveIndex((current) => {
      if (length <= 0) return 0;
      return current === 0 ? length - 1 : current - 1;
    });
  }, [length]);

  return {
    activeIndex: safeIndex,
    goNext,
    goPrevious,
    goTo,
  };
}
