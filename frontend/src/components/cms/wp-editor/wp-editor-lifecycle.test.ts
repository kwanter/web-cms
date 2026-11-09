import { describe, expect, it } from "vitest";

import {
  INITIAL_WP_EDITOR_LIFECYCLE,
  transitionWpEditorLifecycle,
  wpSaveStateFor,
} from "./wp-editor-lifecycle";

import type { WpEditorLifecycle, WpEditorLifecycleEvent } from "./wp-editor-lifecycle";

function run(events: WpEditorLifecycleEvent[]): WpEditorLifecycle {
  return events.reduce(transitionWpEditorLifecycle, INITIAL_WP_EDITOR_LIFECYCLE);
}

const DIRTY = run([{ type: "edited" }]);
const SAVING_DIRTY = run([{ type: "edited" }, { type: "saveStarted" }]);
const SAVE_FAILED_DIRTY = run([{ type: "edited" }, { type: "saveStarted" }, { type: "failed", message: "Gagal" }]);

describe("transitionWpEditorLifecycle", () => {
  it("walks the load lifecycle", () => {
    expect(run([{ type: "loadStarted" }])).toEqual({ activity: "loading", dirty: false, error: null });
    expect(run([{ type: "loadStarted" }, { type: "loadSettled", superseded: false }])).toEqual({
      activity: "idle",
      dirty: false,
      error: null,
    });
    expect(run([{ type: "loadStarted" }, { type: "loadFailed", message: "Gagal memuat" }])).toEqual({
      activity: "idle",
      dirty: false,
      error: "Gagal memuat",
    });
  });

  it("keeps the buffer dirty when the user edited during the read", () => {
    const state = run([
      { type: "loadStarted" },
      { type: "edited" },
      { type: "loadSettled", superseded: true },
    ]);

    expect(state).toEqual({ activity: "idle", dirty: true, error: null });
  });

  it("protects unsaved work for the whole save, not just before it", () => {
    expect(SAVING_DIRTY).toEqual({ activity: "saving", dirty: true, error: null });
    expect(SAVE_FAILED_DIRTY).toEqual({ activity: "idle", dirty: true, error: "Gagal" });
  });

  it("clears dirtiness only when the save covered the current revision", () => {
    expect(run([{ type: "edited" }, { type: "saveStarted" }, { type: "saveSettled", superseded: false }])).toEqual({
      activity: "idle",
      dirty: false,
      error: null,
    });
    expect(run([{ type: "edited" }, { type: "saveStarted" }, { type: "saveSettled", superseded: true }])).toEqual({
      activity: "idle",
      dirty: true,
      error: null,
    });
  });

  it("clears a previous error on the next edit", () => {
    expect(transitionWpEditorLifecycle(SAVE_FAILED_DIRTY, { type: "edited" })).toEqual({
      activity: "idle",
      dirty: true,
      error: null,
    });
  });
});

describe("wpSaveStateFor", () => {
  it("lets activity win so the buttons stay disabled for the whole request", () => {
    expect(wpSaveStateFor(SAVING_DIRTY, true)).toBe("saving");
    expect(wpSaveStateFor({ activity: "loading", dirty: false, error: null }, false)).toBe("loading");
  });

  it("reports a failure even while unsaved work remains", () => {
    expect(wpSaveStateFor(SAVE_FAILED_DIRTY, true)).toBe("error");
  });

  it("distinguishes a dirty buffer, a saved record, and a fresh draft", () => {
    expect(wpSaveStateFor(DIRTY, true)).toBe("dirty");
    expect(wpSaveStateFor(INITIAL_WP_EDITOR_LIFECYCLE, true)).toBe("saved");
    expect(wpSaveStateFor(INITIAL_WP_EDITOR_LIFECYCLE, false)).toBe("idle");
  });
});
