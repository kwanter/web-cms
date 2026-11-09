"use client";

import { useCallback, useRef, useState } from "react";

import { INITIAL_ASYNC_ACTION, transitionAsyncAction } from "@/lib/async-action";

import type { AsyncActionEvent, AsyncActionState } from "@/lib/async-action";

/**
 * Runs one write action with a synchronous re-entrancy guard.
 *
 * `start()` returns whether the action began, so a caller can `return` before
 * firing a request. The ref is the source of truth for that decision; React
 * state is only the render mirror. Both are written in the same handler, which
 * is why a double click cannot slip through the way it does when the guard
 * reads a `saving` boolean that has not re-rendered yet.
 */
export function useAsyncAction() {
  const [state, setState] = useState<AsyncActionState>(INITIAL_ASYNC_ACTION);
  const stateRef = useRef<AsyncActionState>(INITIAL_ASYNC_ACTION);

  const apply = useCallback((event: AsyncActionEvent): boolean => {
    const next = transitionAsyncAction(stateRef.current, event);
    if (next === stateRef.current) return false;
    stateRef.current = next;
    setState(next);
    return true;
  }, []);

  const start = useCallback(() => apply({ type: "start" }), [apply]);
  const succeed = useCallback(() => apply({ type: "succeed" }), [apply]);
  const fail = useCallback((message: string) => apply({ type: "fail", message }), [apply]);
  const reset = useCallback(() => apply({ type: "reset" }), [apply]);

  return { state, start, succeed, fail, reset };
}
