"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export function useRotatingIndex(length: number, intervalMs = 0) {
  const [activeIndex, setActiveIndex] = useState(0);
  const safeIndex = length <= 0 ? 0 : activeIndex % length;
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const clearTimer = useCallback(() => {
    if (intervalRef.current !== null) {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
  }, []);

  const startTimer = useCallback(() => {
    if (intervalMs <= 0 || length < 2) return;
    clearTimer();
    intervalRef.current = setInterval(() => {
      setActiveIndex((current) => (current + 1) % length);
    }, intervalMs);
  }, [intervalMs, length, clearTimer]);

  useEffect(() => {
    startTimer();
    return clearTimer;
  }, [startTimer, clearTimer]);

  const goTo = useCallback(
    (index: number) => {
      setActiveIndex(index);
      startTimer();
    },
    [startTimer],
  );

  const goNext = useCallback(() => {
    setActiveIndex((current) => {
      if (length <= 0) return 0;
      return (current + 1) % length;
    });
    startTimer();
  }, [length, startTimer]);

  const goPrevious = useCallback(() => {
    setActiveIndex((current) => {
      if (length <= 0) return 0;
      return current === 0 ? length - 1 : current - 1;
    });
    startTimer();
  }, [length, startTimer]);

  return {
    activeIndex: safeIndex,
    goNext,
    goPrevious,
    goTo,
  };
}
