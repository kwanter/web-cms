/**
 * Explicit state machine for one write action (save, upload, delete).
 *
 * Callers used to track this with `saving` + `message` + a `*Ref` that blocked
 * a second submit before `saving` re-rendered. That representation cannot say
 * "a request is running" and "the last attempt failed" at the same time, and
 * every consumer had to re-derive the re-entrancy guard.
 *
 * `start` is legal from every settled state, so a form with no load phase
 * (create mode) works unchanged; it is illegal while `pending`, which is what
 * makes a double click a no-op instead of a second request.
 */

export type AsyncActionState =
  | { readonly status: "idle" }
  | { readonly status: "pending" }
  | { readonly status: "succeeded" }
  | { readonly status: "failed"; readonly message: string };

export type AsyncActionEvent =
  | { readonly type: "start" }
  | { readonly type: "succeed" }
  | { readonly type: "fail"; readonly message: string }
  | { readonly type: "reset" };

export const INITIAL_ASYNC_ACTION: AsyncActionState = { status: "idle" };

export function transitionAsyncAction(
  state: AsyncActionState,
  event: AsyncActionEvent,
): AsyncActionState {
  switch (event.type) {
    case "start":
      // The guard: a request already in flight cannot be started again.
      return state.status === "pending" ? state : { status: "pending" };

    case "succeed":
      // A late response from a superseded action must not claim success.
      return state.status === "pending" ? { status: "succeeded" } : state;

    case "fail":
      // Validation failures arrive while idle, and a retry can fail again, so
      // this is legal from every state.
      return { status: "failed", message: event.message };

    case "reset":
      return INITIAL_ASYNC_ACTION;
  }
}
