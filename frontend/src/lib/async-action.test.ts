import { describe, expect, it } from "vitest";

import { INITIAL_ASYNC_ACTION, transitionAsyncAction } from "./async-action";

import type { AsyncActionEvent, AsyncActionState } from "./async-action";

function run(events: AsyncActionEvent[]): AsyncActionState {
  return events.reduce(transitionAsyncAction, INITIAL_ASYNC_ACTION);
}

describe("transitionAsyncAction", () => {
  it("walks idle to succeeded", () => {
    expect(run([{ type: "start" }])).toEqual({ status: "pending" });
    expect(run([{ type: "start" }, { type: "succeed" }])).toEqual({ status: "succeeded" });
  });

  it("records a failure message", () => {
    expect(run([{ type: "start" }, { type: "fail", message: "Gagal" }])).toEqual({
      status: "failed",
      message: "Gagal",
    });
  });

  it("refuses a second start while one is pending", () => {
    const pending = run([{ type: "start" }]);

    expect(transitionAsyncAction(pending, { type: "start" })).toBe(pending);
  });

  it("allows a retry from a failure", () => {
    const failed = run([{ type: "fail", message: "Gagal" }]);

    expect(transitionAsyncAction(failed, { type: "start" })).toEqual({ status: "pending" });
  });

  it("ignores a late success after a reset", () => {
    const reset = run([{ type: "start" }, { type: "reset" }]);

    expect(transitionAsyncAction(reset, { type: "succeed" })).toBe(reset);
  });

  it("accepts a validation failure before any request", () => {
    expect(run([{ type: "fail", message: "Tidak valid" }])).toEqual({
      status: "failed",
      message: "Tidak valid",
    });
  });
});
