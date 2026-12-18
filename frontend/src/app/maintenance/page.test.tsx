import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import MaintenancePage from "./page";

vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(""),
}));

/**
 * The maintenance retry must stay SAME-ORIGIN. The public browser must never
 * fetch the API (and above all never the nested CMS admin API) directly: it
 * asks this Next handler, which probes the public API server-side.
 */
const fetchMock = vi.fn();

let navigatedTo: string | null = null;
let initialLocation = "http://localhost:3000/maintenance";

beforeEach(() => {
  fetchMock.mockReset();
  navigatedTo = null;
  initialLocation = "http://localhost:3000/maintenance";
  vi.stubGlobal("fetch", fetchMock);
  Object.defineProperty(window, "location", {
    configurable: true,
    writable: true,
    value: {
      get href() {
        return navigatedTo ?? initialLocation;
      },
      set href(value: string) {
        navigatedTo = value;
      },
      assign: (value: string) => {
        navigatedTo = value;
      },
      reload: () => {},
    },
  });
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function healthResponse(body: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
    text: async () => JSON.stringify(body),
  } as Response;
}

describe("maintenance page retry", () => {
  it("retries through the same-origin health handler and never targets the API origin", async () => {
    fetchMock.mockResolvedValue(healthResponse({ status: "maintenance", maintenance: true }));

    render(<MaintenancePage />);
    await userEvent.click(screen.getByRole("button", { name: /coba lagi/i }));

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    const [target] = fetchMock.mock.calls[0] as [string];
    // Same-origin: a relative path, never an absolute API origin.
    expect(target).toBe("/api/health");
    expect(target.startsWith("http")).toBe(false);
    expect(target).not.toContain("api.admin");
    expect(target).not.toContain("admin-api");
  });

  it("reloads the page when the handler reports the API is available", async () => {
    fetchMock.mockResolvedValue(healthResponse({ status: "ok", maintenance: false }));

    render(<MaintenancePage />);
    await userEvent.click(screen.getByRole("button", { name: /coba lagi/i }));

    await waitFor(() => expect(navigatedTo).toBe("http://localhost:3000/"));
  });

  it.each(["https://pn-tanahgrogot.go.id", "https://admin.pn-tanahgrogot.go.id"])("retries maintenance on its own origin %s", async (origin) => {
    initialLocation = `${origin}/maintenance`;
    fetchMock.mockResolvedValue(healthResponse({ status: "ok", maintenance: false }));

    render(<MaintenancePage />);
    await userEvent.click(screen.getByRole("button", { name: /coba lagi/i }));

    await waitFor(() => expect(navigatedTo).toBe(`${origin}/`));
    expect(fetchMock).toHaveBeenCalledWith("/api/health", expect.objectContaining({ signal: expect.any(AbortSignal) }));
  });

  it("reports that the system is still under maintenance", async () => {
    fetchMock.mockResolvedValue(healthResponse({ status: "maintenance", maintenance: true }));

    render(<MaintenancePage />);
    await userEvent.click(screen.getByRole("button", { name: /coba lagi/i }));

    await waitFor(() =>
      expect(screen.getByText(/sistem masih dalam pemeliharaan/i)).toBeInTheDocument(),
    );
    expect(navigatedTo).toBeNull();
  });

  it("reports a server error when the handler reports an upstream error", async () => {
    fetchMock.mockResolvedValue(healthResponse({ status: "error", maintenance: false }));

    render(<MaintenancePage />);
    await userEvent.click(screen.getByRole("button", { name: /coba lagi/i }));

    await waitFor(() =>
      expect(screen.getByText(/server merespons dengan galat/i)).toBeInTheDocument(),
    );
  });

  it("reports an unreachable server when the same-origin handler cannot be reached", async () => {
    fetchMock.mockRejectedValue(new Error("network down"));

    render(<MaintenancePage />);
    await userEvent.click(screen.getByRole("button", { name: /coba lagi/i }));

    await waitFor(() =>
      expect(screen.getByText(/tidak dapat menghubungi server/i)).toBeInTheDocument(),
    );
    expect(navigatedTo).toBeNull();
  });

  it("reports an unreachable server when the handler cannot be parsed", async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => {
        throw new Error("invalid json");
      },
      text: async () => "boom",
    } as unknown as Response);

    render(<MaintenancePage />);
    await userEvent.click(screen.getByRole("button", { name: /coba lagi/i }));

    await waitFor(() =>
      expect(screen.getByText(/tidak dapat menghubungi server/i)).toBeInTheDocument(),
    );
  });

  it("bounds the retry with a timeout signal", async () => {
    fetchMock.mockResolvedValue(healthResponse({ status: "maintenance", maintenance: true }));

    render(<MaintenancePage />);
    await userEvent.click(screen.getByRole("button", { name: /coba lagi/i }));

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(init.signal).toBeInstanceOf(AbortSignal);
  });
});
