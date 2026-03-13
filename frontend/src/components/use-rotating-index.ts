"use client";

import { useCallback, useEffect, useState } from "react";

export function useRotatingIndex(length: number, intervalMs = 0) {
  const [activeIndex, setActiveIndex] = useState(0);
  const safeIndex = length <= 0 ? 0 : activeIndex % length;

  useEffect(() => {
    if (intervalMs <= 0 || length < 2) {
      return;
    }

    const timer = window.setInterval(() => {
      setActiveIndex((current) => (current + 1) % length);
    }, intervalMs);

    return () => window.clearInterval(timer);
  }, [intervalMs, length]);

  const goTo = useCallback((index: number) => {
    setActiveIndex(index);
  }, []);

  const goNext = useCallback(() => {
    setActiveIndex((current) => {
      if (length <= 0) {
        return 0;
      }

      return (current + 1) % length;
    });
  }, [length]);

  const goPrevious = useCallback(() => {
    setActiveIndex((current) => {
      if (length <= 0) {
        return 0;
      }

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
