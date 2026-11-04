import { render, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { VisitorTracker } from "./visitor-tracker";

const navigationState = vi.hoisted(() => ({
  pathname: "/",
  query: "",
}));

vi.mock("next/navigation", () => ({
  usePathname: () => navigationState.pathname,
  useSearchParams: () => new URLSearchParams(navigationState.query),
}));

const DAY_FORMAT = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Makassar" });

function trackedKey(offsetDays = 0): string {
  const date = new Date();
  date.setDate(date.getDate() + offsetDays);

  return `web-cms:visitor-tracked:${DAY_FORMAT.format(date)}`;
}

/** Resolve the beacon promise chain without a timer or an executor. */
const flushMicrotasks = () => Promise.resolve().then(() => Promise.resolve());

const fetchMock = vi.fn();

function respondWith(status: number) {
  fetchMock.mockImplementation(() =>
    Promise.resolve(new Response(JSON.stringify({ status: "recorded" }), { status })),
  );
}

describe("VisitorTracker", () => {
  beforeEach(() => {
    navigationState.pathname = "/";
    navigationState.query = "";
    window.sessionStorage.clear();
    fetchMock.mockReset();
    respondWith(202);
    vi.stubGlobal("fetch", fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("records one visit per day and marks the day only after the beacon succeeds", async () => {
    const first = render(<VisitorTracker />);

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(window.sessionStorage.getItem(trackedKey())).toBe("1"));

    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(init).toMatchObject({ method: "POST", keepalive: true });

    first.unmount();
    render(<VisitorTracker />);

    await flushMicrotasks();

    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("does not track again when the route changes on the same day", async () => {
    const view = render(<VisitorTracker />);

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(window.sessionStorage.getItem(trackedKey())).toBe("1"));

    navigationState.pathname = "/berita";
    view.rerender(<VisitorTracker />);

    await flushMicrotasks();

    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("does not send another visit while today's beacon is pending across navigation or remount", async () => {
    const pending = Promise.withResolvers<Response>();
    fetchMock.mockImplementationOnce(() => pending.promise);
    const view = render(<VisitorTracker />);

    navigationState.pathname = "/berita";
    view.rerender(<VisitorTracker />);
    view.unmount();
    render(<VisitorTracker />);

    await flushMicrotasks();
    const sentWhilePending = fetchMock.mock.calls.length;
    const recordedWhilePending = window.sessionStorage.getItem(trackedKey());
    pending.resolve(new Response(null, { status: 202 }));
    await waitFor(() => expect(window.sessionStorage.getItem(trackedKey())).toBe("1"));

    expect(sentWhilePending).toBe(1);
    expect(recordedWhilePending).toBeNull();
  });

  it("keeps retrying after a rejected beacon instead of flagging the day as tracked", async () => {
    respondWith(404);

    const view = render(<VisitorTracker />);

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    await flushMicrotasks();

    expect(window.sessionStorage.getItem(trackedKey())).toBeNull();

    view.unmount();
    respondWith(202);
    render(<VisitorTracker />);

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(window.sessionStorage.getItem(trackedKey())).toBe("1"));
  });

  it("does not inherit yesterday's flag, so a tab that survives midnight still reports", async () => {
    window.sessionStorage.setItem(trackedKey(-1), "1");

    render(<VisitorTracker />);

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(window.sessionStorage.getItem(trackedKey())).toBe("1"));
  });
});
