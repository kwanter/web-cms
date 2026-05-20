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

describe("VisitorTracker", () => {
  beforeEach(() => {
    navigationState.pathname = "/";
    navigationState.query = "";
    window.sessionStorage.clear();
    vi.stubGlobal("fetch", vi.fn(() => Promise.resolve(new Response(JSON.stringify({ status: "recorded" }), { status: 202 }))));
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("tracks only once per browser session across remounts", async () => {
    const first = render(<VisitorTracker />);

    await waitFor(() => expect(fetch).toHaveBeenCalledTimes(1));

    first.unmount();
    render(<VisitorTracker />);

    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(fetch).toHaveBeenCalledTimes(1);
    expect(window.sessionStorage.getItem("web-cms:visitor-tracked")).toBe("1");
  });

  it("does not track again when route changes inside same browser session", async () => {
    const view = render(<VisitorTracker />);

    await waitFor(() => expect(fetch).toHaveBeenCalledTimes(1));

    navigationState.pathname = "/berita";
    view.rerender(<VisitorTracker />);

    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(fetch).toHaveBeenCalledTimes(1);
  });
});
