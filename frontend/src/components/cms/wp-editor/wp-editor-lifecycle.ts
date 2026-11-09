import type { WpSaveState } from "@/components/cms/wp-editor/wp-editor-types";

/**
 * Explicit lifecycle for the Page/Post editor document.
 *
 * The previous representation was a single `WpSaveState` enum
 * (`idle | loading | dirty | saving | saved | error`) that conflated three
 * independent facts:
 *
 * - **activity** — is a read or a write in flight?
 * - **dirtiness** — does the buffer differ from the last persisted snapshot?
 * - **outcome** — did the last operation succeed, and with what message?
 *
 * Because the enum could hold only one value, entering `saving` (or `error`)
 * silently cleared `dirty`. That disabled the beforeunload prompt and the
 * dashboard navigation guard exactly when unsaved work still existed, and it
 * let an edit during a save re-enable the save buttons and start a second
 * overlapping request. Splitting the axes makes those states representable
 * and therefore preventable.
 */

export type WpEditorActivity = "idle" | "loading" | "saving";

export type WpEditorLifecycle = {
  activity: WpEditorActivity;
  /** Orthogonal to `activity`: unsaved work stays protected while a save runs or fails. */
  dirty: boolean;
  error: string | null;
};

export type WpEditorLifecycleEvent =
  | { type: "loadStarted" }
  /** `superseded` is true when the user edited while the read was in flight. */
  | { type: "loadSettled"; superseded: boolean }
  | { type: "loadFailed"; message: string }
  | { type: "edited" }
  | { type: "saveStarted" }
  /** `superseded` is true when the user edited while the write was in flight. */
  | { type: "saveSettled"; superseded: boolean }
  | { type: "failed"; message: string };

export const INITIAL_WP_EDITOR_LIFECYCLE: WpEditorLifecycle = {
  activity: "idle",
  dirty: false,
  error: null,
};

export function transitionWpEditorLifecycle(
  state: WpEditorLifecycle,
  event: WpEditorLifecycleEvent,
): WpEditorLifecycle {
  switch (event.type) {
    case "loadStarted":
      return { ...state, activity: "loading", error: null };

    case "loadSettled":
      // A fresh server snapshot clears dirtiness unless the user edited over it.
      return {
        ...state,
        activity: "idle",
        dirty: event.superseded ? state.dirty : false,
        error: null,
      };

    case "loadFailed":
      return { ...state, activity: "idle", error: event.message };

    case "edited":
      return { ...state, dirty: true, error: null };

    case "saveStarted":
      return { ...state, activity: "saving", error: null };

    case "saveSettled":
      // Edits made during the write are still unsaved, so the buffer stays dirty.
      return { ...state, activity: "idle", dirty: event.superseded ? true : false };

    case "failed":
      return { ...state, activity: "idle", error: event.message };
  }
}

/**
 * The value the topbar and screen render. Activity wins so the buttons stay
 * disabled for the whole request; the nav guard reads `dirty` directly and is
 * therefore unaffected by this projection.
 */
export function wpSaveStateFor(lifecycle: WpEditorLifecycle, hasPersistedId: boolean): WpSaveState {
  if (lifecycle.activity === "loading") return "loading";
  if (lifecycle.activity === "saving") return "saving";
  if (lifecycle.error !== null) return "error";
  if (lifecycle.dirty) return "dirty";
  return hasPersistedId ? "saved" : "idle";
}
