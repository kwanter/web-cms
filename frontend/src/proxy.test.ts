import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const BASE_URL = "http://localhost:3000";

const ORIGINAL_SESSION_COOKIE = process.env.SESSION_COOKIE;
const ORIGINAL_BACKEND_API_BASE_URL = process.env.BACKEND_API_BASE_URL;

/**
 * Build a NextRequest as the Next 16 middleware runtime would receive it.
 * Omitting `cookie` simulates a browser session with no session cookie set.
 */
function buildRequest(
  pathname: string,
  cookie?: string,
  requestHeaders?: HeadersInit,
): NextRequest {
  const headers = new Headers(requestHeaders);
  if (cookie) headers.set("cookie", cookie);
  return new NextRequest(new URL(pathname, BASE_URL), { headers });
}

/**
 * The cookie constant is resolved at module load, so every case resets the
 * module registry (and the SESSION_COOKIE env) and re-imports the proxy. This
 * is the same restart requirement operators hit at runtime.
 */
beforeEach(() => {
  vi.resetModules();
  delete process.env.SESSION_COOKIE;
  // Keep the maintenance check out of the cookie-gate tests: with no backend
  // URL configured it short-circuits to "not maintenance" without a fetch.
  delete process.env.BACKEND_API_BASE_URL;
});

afterEach(() => {
  if (ORIGINAL_SESSION_COOKIE === undefined) {
    delete process.env.SESSION_COOKIE;
  } else {
    process.env.SESSION_COOKIE = ORIGINAL_SESSION_COOKIE;
  }
  if (ORIGINAL_BACKEND_API_BASE_URL === undefined) {
    delete process.env.BACKEND_API_BASE_URL;
  } else {
    process.env.BACKEND_API_BASE_URL = ORIGINAL_BACKEND_API_BASE_URL;
  }
});

describe("proxy session-cookie gate", () => {
  it("redirects to /cms/login with redirect=/cms/dashboard when the cookie is missing", async () => {
    const { proxy } = await import("@/proxy");

    const response = await proxy(buildRequest("/cms/dashboard"));

    expect(response.status).toBe(307);
    const location = response.headers.get("location") ?? "";
    expect(location).toContain("/cms/login");
    // searchParams encodes the value, so assert the decoded contract.
    expect(new URL(location).searchParams.get("redirect")).toBe(
      "/cms/dashboard",
    );
  });

  it("allows the request through when the default web-cms-session cookie is present", async () => {
    const { proxy } = await import("@/proxy");

    const response = await proxy(
      buildRequest("/cms/dashboard", "web-cms-session=1"),
    );

    expect(response.headers.get("location")).toBeNull();
  });

  it("allows only the matching cookie when SESSION_COOKIE is customized", async () => {
    process.env.SESSION_COOKIE = "custom-session";
    const { proxy } = await import("@/proxy");

    const allowed = await proxy(
      buildRequest("/cms/dashboard", "custom-session=1"),
    );

    expect(allowed.headers.get("location")).toBeNull();
  });

  it("rejects the fallback cookie name when a custom SESSION_COOKIE is configured", async () => {
    process.env.SESSION_COOKIE = "custom-session";
    const { proxy } = await import("@/proxy");

    const response = await proxy(
      buildRequest("/cms/dashboard", "web-cms-session=1"),
    );

    expect(response.status).toBe(307);
    expect(response.headers.get("location") ?? "").toContain("/cms/login");
  });

  it("binds the cookie name at module load, so later env changes require a module reset", async () => {
    // Imported while SESSION_COOKIE is unset → binds to the web-cms-session fallback.
    const { proxy } = await import("@/proxy");

    // Mutating the env after import has no effect until the module is reloaded.
    process.env.SESSION_COOKIE = "custom-session";

    const response = await proxy(
      buildRequest("/cms/dashboard", "web-cms-session=1"),
    );

    expect(response.headers.get("location")).toBeNull();
  });
});

describe("proxy maintenance probe (fail open on uncertainty)", () => {
  function healthResponse(
    status: number,
    body: unknown = {},
    jsonThrows = false,
  ): Response {
    return {
      ok: status >= 200 && status < 300,
      status,
      json: async () => {
        if (jsonThrows) throw new Error("invalid json");
        return body;
      },
      text: async () => (typeof body === "string" ? body : JSON.stringify(body)),
    } as Response;
  }

  async function runProxy(opts: {
    status: number;
    body?: unknown;
    jsonThrows?: boolean;
    fetchThrows?: boolean;
  }): Promise<Response> {
    process.env.BACKEND_API_BASE_URL = "http://stub.local/api/v1/public";
    const fetchImpl = opts.fetchThrows
      ? vi.fn(async () => {
          throw new Error("ECONNREFUSED");
        })
      : vi.fn(async () =>
          healthResponse(opts.status, opts.body, opts.jsonThrows),
        );
    vi.stubGlobal("fetch", fetchImpl);
    try {
      const { proxy } = await import("@/proxy");
      return await proxy(buildRequest("/some-page"));
    } finally {
      vi.unstubAllGlobals();
    }
  }

  it("rewrites to maintenance on an authoritative 503", async () => {
    const response = await runProxy({ status: 503 });
    expect(response.headers.get("x-middleware-rewrite")).not.toBeNull();
  });

  it("rewrites on HTTP 200 with maintenance === true", async () => {
    const response = await runProxy({ status: 200, body: { maintenance: true } });
    expect(response.headers.get("x-middleware-rewrite")).not.toBeNull();
  });

  it("continues on HTTP 200 with maintenance !== true", async () => {
    const response = await runProxy({ status: 200, body: { maintenance: false } });
    expect(response.headers.get("x-middleware-rewrite")).toBeNull();
  });

  it("fails open (continues) when the probe throws a network error", async () => {
    const response = await runProxy({ status: 200, fetchThrows: true });
    expect(response.headers.get("x-middleware-rewrite")).toBeNull();
  });

  it("fails open (continues) on invalid JSON", async () => {
    const response = await runProxy({ status: 200, jsonThrows: true });
    expect(response.headers.get("x-middleware-rewrite")).toBeNull();
  });

  it("fails open (continues) on an unrelated 5xx", async () => {
    const response = await runProxy({ status: 500 });
    expect(response.headers.get("x-middleware-rewrite")).toBeNull();
  });

  it("fails open (continues) on 404/401", async () => {
    const r1 = await runProxy({ status: 404 });
    expect(r1.headers.get("x-middleware-rewrite")).toBeNull();
    const r2 = await runProxy({ status: 401 });
    expect(r2.headers.get("x-middleware-rewrite")).toBeNull();
  });
});
describe("proxy public cache headers", () => {
  it.each(["/", "/berita", "/pencarian"])(
    "sets proxy no-store headers on public document passthrough %s",
    async (pathname) => {
      const { proxy } = await import("@/proxy");

      const response = await proxy(buildRequest(pathname));

      expect(response.headers.get("cdn-cache-control")).toBe("no-store");
      expect(response.headers.get("surrogate-control")).toBe("no-store");
      expect(response.headers.get("x-litespeed-cache-control")).toBe("no-cache");
      expect(response.headers.get("cache-control")).toBeNull();
    },
  );

  it("sets proxy no-store headers on public RSC passthrough", async () => {
    const { proxy } = await import("@/proxy");

    const response = await proxy(
      buildRequest("/berita?_rsc=flight", undefined, { RSC: "1" }),
    );

    expect(response.headers.get("cdn-cache-control")).toBe("no-store");
    expect(response.headers.get("surrogate-control")).toBe("no-store");
    expect(response.headers.get("x-litespeed-cache-control")).toBe("no-cache");
    expect(response.headers.get("cache-control")).toBeNull();
  });

  it.each([
    "/api/v1/health",
    "/_next/static/chunk.js",
    "/_next/image?url=%2Flogo.png",
    "/maintenance",
    "/assets/site.css",
    "/favicon.ico",
  ])("does not set proxy public cache headers on excluded path %s", async (pathname) => {
    const { proxy } = await import("@/proxy");

    const response = await proxy(buildRequest(pathname));

    expect(response.headers.get("cdn-cache-control")).toBeNull();
    expect(response.headers.get("surrogate-control")).toBeNull();
    expect(response.headers.get("x-litespeed-cache-control")).toBeNull();
    expect(response.headers.get("cache-control")).toBeNull();
  });

  // /cms/dashboard without a session cookie 307s to login before headers
  // are applied, so it is not part of this table.
  it.each(["/cms", "/cms/login"])(
    "sets private no-store on CMS path %s (AUD-46)",
    async (pathname) => {
      const { proxy } = await import("@/proxy");

      const response = await proxy(buildRequest(pathname));

      expect(response.headers.get("cache-control")).toBe(
        "private, no-store, max-age=0, must-revalidate",
      );
      // Public-proxy no-store headers are NOT applied to CMS responses.
      expect(response.headers.get("cdn-cache-control")).toBeNull();
    },
  );
});

describe("proxy maintenance no-store headers", () => {
  it("sets private/no-store on authoritative maintenance rewrite", async () => {
    process.env.BACKEND_API_BASE_URL = "http://stub.local/api/v1/public";
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({
        ok: false,
        status: 503,
        json: async () => ({}),
        text: async () => "",
      }) as Response),
    );
    try {
      const { proxy } = await import("@/proxy");
      const response = await proxy(buildRequest("/berita"));
      expect(response.headers.get("cache-control")).toContain("no-store");
      expect(response.headers.get("cdn-cache-control")).toBe("no-store");
      expect(response.headers.get("surrogate-control")).toBe("no-store");
      expect(response.headers.get("x-middleware-rewrite")).not.toBeNull();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("does not set maintenance no-store when failing open", async () => {
    process.env.BACKEND_API_BASE_URL = "http://stub.local/api/v1/public";
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new Error("ECONNREFUSED");
      }),
    );
    try {
      const { proxy } = await import("@/proxy");
      const response = await proxy(buildRequest("/berita"));
      expect(response.headers.get("x-middleware-rewrite")).toBeNull();
      expect(response.headers.get("cache-control")).toBeNull();
      expect(response.headers.get("pragma")).toBeNull();
      expect(response.headers.get("expires")).toBeNull();
      expect(response.headers.get("cdn-cache-control")).toBe("no-store");
      expect(response.headers.get("surrogate-control")).toBe("no-store");
      expect(response.headers.get("x-litespeed-cache-control")).toBe("no-cache");
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
