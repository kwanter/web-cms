import { act, cleanup, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { StatusAutoRefresh } from "@/components/status-auto-refresh";

const refresh = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh }),
}));

function setVisibility(state: "visible" | "hidden") {
  Object.defineProperty(document, "visibilityState", {
    configurable: true,
    get: () => state,
  });
}

describe("StatusAutoRefresh", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    refresh.mockClear();
    setVisibility("visible");
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    setVisibility("visible");
  });

  it("re-requests the server render once per interval", () => {
    render(<StatusAutoRefresh intervalMs={30_000} />);

    act(() => {
      vi.advanceTimersByTime(30_000);
    });
    expect(refresh).toHaveBeenCalledTimes(1);

    act(() => {
      vi.advanceTimersByTime(30_000);
    });
    expect(refresh).toHaveBeenCalledTimes(2);
  });

  it("leaves a hidden tab alone", () => {
    setVisibility("hidden");
    render(<StatusAutoRefresh intervalMs={30_000} />);

    act(() => {
      vi.advanceTimersByTime(90_000);
    });

    expect(refresh).not.toHaveBeenCalled();
  });

  it("refreshes immediately when the reader returns to the tab", () => {
    setVisibility("hidden");
    render(<StatusAutoRefresh intervalMs={30_000} />);

    setVisibility("visible");
    act(() => {
      document.dispatchEvent(new Event("visibilitychange"));
    });

    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it("stops when unmounted", () => {
    const { unmount } = render(<StatusAutoRefresh intervalMs={30_000} />);

    unmount();
    act(() => {
      vi.advanceTimersByTime(90_000);
    });

    expect(refresh).not.toHaveBeenCalled();
  });
});
