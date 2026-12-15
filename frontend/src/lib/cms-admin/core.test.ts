import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  AdminApiError,
  ValidationError,
  adminFormRequest,
  adminRequest,
} from "@/lib/cms-admin/core";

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

// ── B1: a failed CSRF bootstrap must not poison the cache forever ──
describe("ensureCsrfToken — failure recovery", () => {
  beforeEach(() => {
    vi.stubGlobal("document", { cookie: "XSRF-TOKEN=token" });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("resets the cached promise on failure so the next call retries", async () => {
    const fetchMock = vi.fn<
      (url: RequestInfo | URL, init?: RequestInit) => Promise<Response>
    >()
      // 1st csrf-cookie bootstrap fails, 2nd succeeds, then the endpoint.
      .mockRejectedValueOnce(new TypeError("Failed to fetch"))
      .mockResolvedValueOnce(jsonResponse({}))
      .mockResolvedValueOnce(jsonResponse({ ok: true }));

    vi.stubGlobal("fetch", fetchMock);
    const { adminRequest } = await importCore();

    // First POST: csrf bootstrap rejects, request fails.
    await expect(
      adminRequest("admin/posts", { method: "POST", body: { a: 1 } }),
    ).rejects.toThrow("Failed to fetch");

    // Second POST: cached rejected promise was cleared → bootstrap retried.
    const result = await adminRequest("admin/posts", {
      method: "POST",
      body: { a: 1 },
    });
    expect(result).toEqual({ ok: true });

    const csrfCalls = fetchMock.mock.calls.filter(([target]) =>
      String(target).includes("csrf-cookie"),
    );
    expect(csrfCalls).toHaveLength(2);
  });

  it("refetches the bootstrap when the XSRF cookie is gone", async () => {
    const cookieState = { value: "XSRF-TOKEN=token" };
    vi.stubGlobal("document", {
      get cookie() {
        return cookieState.value;
      },
    });

    const fetchMock = vi.fn<
      (url: RequestInfo | URL, init?: RequestInit) => Promise<Response>
    >(async (target) => {
      if (String(target).includes("csrf-cookie")) {
        // The bootstrap is what sets the cookie in a real browser.
        cookieState.value = "XSRF-TOKEN=token";
        return jsonResponse({});
      }
      return jsonResponse({ ok: true });
    });

    vi.stubGlobal("fetch", fetchMock);
    const { adminRequest } = await importCore();

    await adminRequest("admin/posts", { method: "POST", body: { a: 1 } });

    // The browser expired the cookie; the cached bootstrap is now useless.
    cookieState.value = "";
    await adminRequest("admin/posts", { method: "POST", body: { a: 1 } });

    const csrfCalls = fetchMock.mock.calls.filter(([target]) =>
      String(target).includes("csrf-cookie"),
    );
    expect(csrfCalls).toHaveLength(2);
  });

  it("drops the cached bootstrap after a 419 so the next write recovers", async () => {
    vi.stubGlobal("document", { cookie: "XSRF-TOKEN=token" });

    let endpointCalls = 0;
    const fetchMock = vi.fn<
      (url: RequestInfo | URL, init?: RequestInit) => Promise<Response>
    >(async (target) => {
      if (String(target).includes("csrf-cookie")) return jsonResponse({});
      endpointCalls += 1;
      return endpointCalls === 1
        ? jsonResponse({ message: "CSRF token mismatch" }, 419)
        : jsonResponse({ ok: true });
    });

    vi.stubGlobal("fetch", fetchMock);
    const { adminRequest } = await importCore();

    await expect(
      adminRequest("admin/posts", { method: "POST", body: { a: 1 } }),
    ).rejects.toMatchObject({ status: 419 });

    await expect(
      adminRequest("admin/posts", { method: "POST", body: { a: 1 } }),
    ).resolves.toEqual({ ok: true });

    const csrfCalls = fetchMock.mock.calls.filter(([target]) =>
      String(target).includes("csrf-cookie"),
    );
    expect(csrfCalls).toHaveLength(2);
  });
});

// ── D3: blob downloads share the admin transport contract ──
describe("adminBlobRequest", () => {
  beforeEach(() => {
    vi.stubGlobal("document", { cookie: "XSRF-TOKEN=token" });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("returns the blob with CSRF preflight on POST", async () => {
    const fetchMock = vi.fn<
      (url: RequestInfo | URL, init?: RequestInit) => Promise<Response>
    >(async (target) => {
      if (String(target).includes("csrf-cookie")) return jsonResponse({});
      // Node 22 expects Blob.stream(), which jsdom does not implement.
      return new Response("zip-bytes", {
        headers: { "Content-Type": "application/zip" },
      });
    });

    vi.stubGlobal("fetch", fetchMock);
    const { adminBlobRequest } = await importCore();

    const result = await adminBlobRequest("admin/media-files/bulk-download", {
      method: "POST",
      body: { ids: [1, 2] },
    });
    expect(result.size).toBeGreaterThan(0);
    expect(result.type).toBe("application/zip");
    expect(await result.text()).toBe("zip-bytes");

    const endpointCall = fetchMock.mock.calls.find(
      ([target]) => !String(target).includes("csrf-cookie"),
    );
    expect(endpointCall?.[1]?.headers).toMatchObject({
      "X-XSRF-TOKEN": "token",
    });
    // POST is not idempotent — exactly one endpoint attempt.
    expect(
      fetchMock.mock.calls.filter(
        ([target]) => !String(target).includes("csrf-cookie"),
      ),
    ).toHaveLength(1);
  });

  it("throws AdminApiError on a non-2xx response", async () => {
    const fetchMock = vi.fn<
      (url: RequestInfo | URL, init?: RequestInit) => Promise<Response>
    >(async () =>
      jsonResponse({ message: "Not found" }, 404),
    );

    vi.stubGlobal("fetch", fetchMock);
    const { adminBlobRequest, AdminApiError } = await importCore();

    await expect(
      adminBlobRequest(`admin/media-files/99/download`),
    ).rejects.toBeInstanceOf(AdminApiError);
  });
});

describe("adminBytesRequest body timeout", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("rejects when the response body stalls past the deadline", async () => {
    const stalled = {
      ok: true,
      status: 200,
      body: null,
      arrayBuffer: () => new Promise<ArrayBuffer>(() => {}),
    } as unknown as Response;
    const fetchMock = vi.fn(async () => stalled);
    vi.stubGlobal("fetch", fetchMock);

    const { adminBytesRequest } = await importCore();

    await expect(
      adminBytesRequest("admin/media-files/7/download", { timeoutMs: 30 }),
    ).rejects.toThrow(/timed out/i);
  });

  it("returns bytes when the body resolves before the deadline", async () => {
    const bytes = new Uint8Array([0x25, 0x50, 0x44, 0x46]);
    const fetchMock = vi.fn(async () => new Response(bytes, { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    const { adminBytesRequest } = await importCore();

    await expect(
      adminBytesRequest("admin/media-files/7/download", { timeoutMs: 1000 }),
    ).resolves.toEqual(bytes);
  });
});

// ── E3: CSRF + error mapping + method spoofing ──────────────
//
// Same harness as above: importCore() resets module state (cached CSRF
// promise, unauthorized handler binding) per test.

function csrfThenEndpoint(
  endpoint: (init?: RequestInit) => Response,
): (url: RequestInfo | URL, init?: RequestInit) => Promise<Response> {
  return async (target, init) => {
    if (String(target).includes("csrf-cookie")) return jsonResponse({});
    return endpoint(init);
  };
}

describe("adminRequest CSRF", () => {
  beforeEach(() => {
    vi.stubGlobal("document", { cookie: "XSRF-TOKEN=abc123" });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("attaches X-XSRF-TOKEN from cookie on non-GET requests", async () => {
    const fetchMock = vi.fn(csrfThenEndpoint(() => jsonResponse({ ok: true })));
    vi.stubGlobal("fetch", fetchMock);
    const { adminRequest } = await importCore();

    await adminRequest("admin/posts", { method: "POST", body: { a: 1 } });

    const postCall = fetchMock.mock.calls.find(
      ([target, init]) =>
        !String(target).includes("csrf-cookie") && init?.method === "POST",
    );
    expect(postCall).toBeDefined();
    expect(
      new Headers(postCall?.[1]?.headers).get("X-XSRF-TOKEN"),
    ).toBe("abc123");
  });

  it("does not attach the CSRF header on GET", async () => {
    const fetchMock = vi.fn<(url: RequestInfo | URL, init?: RequestInit) => Promise<Response>>(
      (target) => Promise.resolve(jsonResponse({ ok: true })),
    );
    vi.stubGlobal("fetch", fetchMock);
    const { adminRequest } = await importCore();

    await adminRequest("admin/posts");

    expect(new Headers(fetchMock.mock.calls[0]?.[1]?.headers).get("X-XSRF-TOKEN")).toBeNull();
  });

  it("retries CSRF bootstrap when the first attempt fails (promise not cached)", async () => {
    // E3/B1: a rejected bootstrap must not poison the cached promise — the
    // next non-GET request bootstraps again instead of failing forever.
    const fetchMock = vi.fn<
      (url: RequestInfo | URL, init?: RequestInit) => Promise<Response>
    >(async (target) => {
      if (String(target).includes("csrf-cookie")) {
        if (fetchMock.mock.calls.filter(([t]) => String(t).includes("csrf-cookie")).length === 1) {
          return Promise.reject(new TypeError("Failed to fetch"));
        }
        return jsonResponse({});
      }
      return jsonResponse({ ok: true });
    });
    vi.stubGlobal("fetch", fetchMock);
    const { adminRequest } = await importCore();

    // First POST fails on the CSRF preflight (network down).
    await expect(
      adminRequest("admin/posts", { method: "POST", body: { a: 1 } }),
    ).rejects.toThrow();

    // Second POST re-attempts bootstrap (network recovered) and succeeds.
    await expect(
      adminRequest("admin/posts", { method: "POST", body: { a: 1 } }),
    ).resolves.toEqual({ ok: true });

    const bootstrapCalls = fetchMock.mock.calls.filter(([t]) =>
      String(t).includes("csrf-cookie"),
    );
    expect(bootstrapCalls).toHaveLength(2);
  });
});

describe("adminRequest error mapping", () => {
  beforeEach(() => {
    vi.stubGlobal("document", { cookie: "XSRF-TOKEN=abc123" });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("invokes the unauthorized handler on 401", async () => {
    const onUnauthorized = vi.fn();

    const fetchMock = vi.fn(() => Promise.resolve(jsonResponse({ message: "Unauthenticated." }, 401)));
    vi.stubGlobal("fetch", fetchMock);
    const { adminRequest, AdminApiError, setUnauthorizedHandler } = await importCore();
    setUnauthorizedHandler(onUnauthorized);

    await expect(adminRequest("admin/posts")).rejects.toThrow(AdminApiError);
    expect(onUnauthorized).toHaveBeenCalledTimes(1);
  });

  it("skips the unauthorized handler for auth/* paths", async () => {
    const onUnauthorized = vi.fn();

    const fetchMock = vi.fn(() => Promise.resolve(jsonResponse({ message: "Invalid credentials." }, 401)));
    vi.stubGlobal("fetch", fetchMock);
    const { adminRequest, AdminApiError, setUnauthorizedHandler } = await importCore();
    setUnauthorizedHandler(onUnauthorized);

    await expect(adminRequest("auth/login", { method: "POST", body: {} })).rejects.toThrow(
      AdminApiError,
    );
    expect(onUnauthorized).not.toHaveBeenCalled();
  });

  it("throws ValidationError carrying server field errors on 422", async () => {
    const fetchMock = vi.fn(() =>
      Promise.resolve(
        jsonResponse(
          { message: "The given data was invalid.", errors: { title: ["Judul wajib diisi."] } },
          422,
        ),
      ),
    );
    vi.stubGlobal("fetch", fetchMock);
    const { adminRequest, ValidationError } = await importCore();

    const error = (await adminRequest("admin/posts", { method: "POST", body: {} }).catch(
      (e) => e,
    )) as ValidationError;
    expect(error).toBeInstanceOf(ValidationError);
    expect(error.fieldErrors).toEqual({ title: ["Judul wajib diisi."] });
  });
});

describe("adminFormRequest method spoofing", () => {
  beforeEach(() => {
    vi.stubGlobal("document", { cookie: "XSRF-TOKEN=abc123" });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("POSTs with _method=PUT for PUT requests", async () => {
    const fetchMock = vi.fn(csrfThenEndpoint(() => jsonResponse({ ok: true })));
    vi.stubGlobal("fetch", fetchMock);
    const { adminFormRequest } = await importCore();

    const formData = new FormData();
    formData.append("title", "x");
    await adminFormRequest<{ ok: boolean }>("admin/posts/1", {
      method: "PUT",
      formData,
    });

    const endpointCall = fetchMock.mock.calls.find(
      ([target]) => !String(target).includes("csrf-cookie"),
    );
    expect(endpointCall?.[1]?.method).toBe("POST");
    expect((endpointCall?.[1]?.body as FormData).get("_method")).toBe("PUT");
    expect(new Headers(endpointCall?.[1]?.headers).get("X-XSRF-TOKEN")).toBe("abc123");
  });

  it("does not add _method for plain POST", async () => {
    const fetchMock = vi.fn(csrfThenEndpoint(() => jsonResponse({ ok: true })));
    vi.stubGlobal("fetch", fetchMock);
    const { adminFormRequest } = await importCore();

    const formData = new FormData();
    await adminFormRequest<{ ok: boolean }>("admin/media", { formData });

    const endpointCall = fetchMock.mock.calls.find(
      ([target]) => !String(target).includes("csrf-cookie"),
    );
    expect(endpointCall?.[1]?.method).toBe("POST");
    expect((endpointCall?.[1]?.body as FormData).get("_method")).toBeNull();
  });
});
