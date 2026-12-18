import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { GET } from "./route";

/**
 * The maintenance retry must never talk to the API from the browser: the
 * public browser talks to this same-origin Next handler, and the handler
 * probes the PUBLIC API server-side. These tests pin both halves — the
 * browser-side path stays relative, and the server-side probe always targets
 * the public API origin, never the nested CMS admin API.
 */
const PUBLIC_API_ORIGIN = "https://api.pn-tanahgrogot.go.id";

const fetchMock = vi.fn();

function jsonResponse(status: number, body: unknown): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
    text: async () => JSON.stringify(body),
  } as Response;
}

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubEnv("BACKEND_API_BASE_URL", `${PUBLIC_API_ORIGIN}/api/v1/public`);
  vi.stubEnv("NEXT_PUBLIC_BACKEND_API_BASE_URL", "https://admin-api.pn-tanahgrogot.go.id/api/v1");
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

async function callHealth(): Promise<{ status: number; body: { status: string; maintenance: boolean } }> {
  const response = await GET();
  return { status: response.status, body: (await response.json()) as { status: string; maintenance: boolean } };
}

describe("GET /api/public/health", () => {
  it("probes the PUBLIC API origin server-side, never the CMS admin API", async () => {
    fetchMock.mockResolvedValue(jsonResponse(200, { maintenance: false }));

    await callHealth();

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [probedUrl] = fetchMock.mock.calls[0] as [string];
    expect(probedUrl).toBe(`${PUBLIC_API_ORIGIN}/api/v1/health`);
    expect(probedUrl).not.toContain("api.admin");
  });

  it("reports ok when the API answers without maintenance", async () => {
    fetchMock.mockResolvedValue(jsonResponse(200, { maintenance: false }));

    const { status, body } = await callHealth();

    expect(status).toBe(200);
    expect(body).toEqual({ status: "ok", maintenance: false });
  });

  it("reports maintenance on an authoritative 503", async () => {
    fetchMock.mockResolvedValue(jsonResponse(503, {}));

    const { body } = await callHealth();

    expect(body).toEqual({ status: "maintenance", maintenance: true });
  });

  it("reports maintenance on HTTP 200 with maintenance === true", async () => {
    fetchMock.mockResolvedValue(jsonResponse(200, { maintenance: true }));

    const { body } = await callHealth();

    expect(body).toEqual({ status: "maintenance", maintenance: true });
  });

  it("reports an error when the API answers with an unrelated status", async () => {
    fetchMock.mockResolvedValue(jsonResponse(500, {}));

    const { body } = await callHealth();

    expect(body).toEqual({ status: "error", maintenance: false });
  });

  it("fails open as unavailable on a network error instead of throwing", async () => {
    fetchMock.mockRejectedValue(new Error("ECONNREFUSED"));

    const { status, body } = await callHealth();

    expect(status).toBe(200);
    expect(body).toEqual({ status: "unavailable", maintenance: false });
  });

  it("fails open as unavailable on an unparseable payload", async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => {
        throw new Error("invalid json");
      },
      text: async () => "not json",
    } as unknown as Response);

    const { body } = await callHealth();

    expect(body).toEqual({ status: "unavailable", maintenance: false });
  });

  it.each([null, [], {}, "healthy", 1])("reports unusable JSON %j without claiming the API is healthy", async (payload) => {
    fetchMock.mockResolvedValue(jsonResponse(200, payload));

    const { body } = await callHealth();

    expect(body).toEqual({ status: "unavailable", maintenance: false });
  });

  it("never treats uncertainty as maintenance", async () => {
    fetchMock.mockRejectedValue(new Error("timeout"));

    const { body } = await callHealth();

    expect(body.maintenance).toBe(false);
  });

  it("answers without an upstream call when the server API base is not configured", async () => {
    vi.stubEnv("BACKEND_API_BASE_URL", "");

    const { status, body } = await callHealth();

    expect(status).toBe(200);
    expect(body).toEqual({ status: "unavailable", maintenance: false });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("bounds the upstream probe with a timeout signal", async () => {
    fetchMock.mockResolvedValue(jsonResponse(200, { maintenance: false }));

    await callHealth();

    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(init.signal).toBeInstanceOf(AbortSignal);
  });

  it("is never cached", async () => {
    fetchMock.mockResolvedValue(jsonResponse(200, { maintenance: false }));

    const response = await GET();

    expect(response.headers.get("cache-control")).toContain("no-store");
  });
});
