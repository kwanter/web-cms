import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { AdminApiError, ValidationError } from "@/lib/cms-admin/core";

describe("AdminApiError", () => {
  it("uses response message when present", () => {
    const error = new AdminApiError(500, { message: "Server exploded" });
    expect(error.status).toBe(500);
    expect(error.message).toBe("Server exploded");
    expect(error.name).toBe("AdminApiError");
  });

  it("falls back to status text when data is null", () => {
    const error = new AdminApiError(503, null);
    expect(error.message).toBe("API error 503");
  });
});

describe("ValidationError", () => {
  it("carries field errors", () => {
    const error = new ValidationError({ label: ["Label wajib diisi"] });
    expect(error.status).toBe(422);
    expect(error.fieldErrors).toEqual({ label: ["Label wajib diisi"] });
    expect(error.name).toBe("ValidationError");
  });
});

// ── B3: retry is method-aware ───────────────────────────────
// GET/HEAD/OPTIONS retry once on a transient network failure; non-idempotent
// methods (POST/PUT/DELETE) never retry, so a dropped connection can't
// duplicate a mutation. Tested through the public adminRequest entry. Module
// state is reset per test so the cached CSRF promise + module-load base URL
// don't leak between cases.
async function importCore() {
  vi.resetModules();
  return (await import("./core")) as typeof import("./core");
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("adminRequest retry — method aware", () => {
  beforeEach(() => {
    vi.stubGlobal("document", { cookie: "XSRF-TOKEN=token" });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("retries once on a network error for GET", async () => {
    const fetchMock = vi
      .fn<(url: RequestInfo | URL, init?: RequestInit) => Promise<Response>>()
      .mockRejectedValueOnce(new TypeError("Failed to fetch"))
      .mockResolvedValueOnce(jsonResponse({ ok: true }));

    vi.stubGlobal("fetch", fetchMock);
    const { adminRequest } = await importCore();

    const result = await adminRequest("admin/posts");

    expect(result).toEqual({ ok: true });
    // GET has no CSRF preflight, so exactly 2 fetches = 1 initial + 1 retry.
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("does NOT retry a network error for POST", async () => {
    // The CSRF preflight (GET /sanctum/csrf-cookie) must resolve so the POST
    // endpoint is actually reached; only the endpoint call rejects.
    const fetchMock = vi.fn<
      (url: RequestInfo | URL, init?: RequestInit) => Promise<Response>
    >(async (target) => {
      if (String(target).includes("csrf-cookie")) return jsonResponse({});
      return Promise.reject(new TypeError("Failed to fetch"));
    });

    vi.stubGlobal("fetch", fetchMock);
    const { adminRequest } = await importCore();

    await expect(
      adminRequest("admin/posts", { method: "POST", body: { a: 1 } }),
    ).rejects.toThrow();

    const endpointCalls = fetchMock.mock.calls.filter(
      ([target]) => !String(target).includes("csrf-cookie"),
    );
    // Exactly one POST attempt — a retry would be a second endpoint call and
    // risk duplicating the mutation.
    expect(endpointCalls).toHaveLength(1);
    expect(endpointCalls[0]?.[1]?.method).toBe("POST");
  });

  it("does not retry when the internal timeout aborts the request", async () => {
    // A fetch that respects the abort signal, plus a short timeoutMs, lets the
    // real timer fire controller.abort() → the signal flips to aborted and the
    // in-flight fetch rejects with AbortError. The catch must surface without
    // retrying (controller.signal.aborted is true).
    const fetchMock = vi.fn<
      (url: RequestInfo | URL, init?: RequestInit) => Promise<Response>
    >((_url, init) =>
      new Promise((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () =>
          reject(Object.assign(new DOMException("aborted", "AbortError"))),
        );
      }),
    );

    vi.stubGlobal("fetch", fetchMock);
    const { adminRequest } = await importCore();

    await expect(
      adminRequest("admin/posts", { timeoutMs: 5 }),
    ).rejects.toThrow();

    const endpointCalls = fetchMock.mock.calls.filter(
      ([target]) => !String(target).includes("csrf-cookie"),
    );
    expect(endpointCalls).toHaveLength(1);
  });
});
