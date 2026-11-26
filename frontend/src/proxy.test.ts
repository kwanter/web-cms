import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const PUBLIC_ORIGIN = "https://pn-tanahgrogot.go.id";
const CMS_ORIGIN = "https://admin.pn-tanahgrogot.go.id";

const ORIGINAL_SESSION_COOKIE = process.env.SESSION_COOKIE;
const ORIGINAL_BACKEND_API_BASE_URL = process.env.BACKEND_API_BASE_URL;
const ORIGINAL_FRONTEND_URL = process.env.FRONTEND_URL;
const ORIGINAL_CMS_FRONTEND_URL = process.env.CMS_FRONTEND_URL;

/**
 * Build a NextRequest as the Next 16 middleware runtime would receive it.
 * Omitting `cookie` simulates a browser session with no session cookie set.
 *
 * The raw `Host` header is always set: host-based routing reads it directly
 * (never a forwarded-host value), so a request without one is an unknown
 * host and must fail closed.
 */
function buildRequest(
  pathname: string,
  cookie?: string,
  requestHeaders?: HeadersInit,
  origin = PUBLIC_ORIGIN,
): NextRequest {
  const headers = new Headers(requestHeaders);
  if (cookie) headers.set("cookie", cookie);
  headers.set("host", new URL(origin).host);
  return new NextRequest(new URL(pathname, origin), { headers });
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
  process.env.FRONTEND_URL = PUBLIC_ORIGIN;
  process.env.CMS_FRONTEND_URL = CMS_ORIGIN;
});

afterEach(() => {
  vi.unstubAllEnvs();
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
  if (ORIGINAL_FRONTEND_URL === undefined) {
    delete process.env.FRONTEND_URL;
  } else {
    process.env.FRONTEND_URL = ORIGINAL_FRONTEND_URL;
  }
  if (ORIGINAL_CMS_FRONTEND_URL === undefined) {
    delete process.env.CMS_FRONTEND_URL;
  } else {
    process.env.CMS_FRONTEND_URL = ORIGINAL_CMS_FRONTEND_URL;
  }
});

describe("proxy session-cookie gate", () => {
  it("redirects to /cms/login with redirect=/cms/dashboard when the cookie is missing", async () => {
    const { proxy } = await import("@/proxy");

    const response = await proxy(buildRequest("/cms/dashboard", undefined, undefined, CMS_ORIGIN));

    expect(response.status).toBe(307);
    const location = response.headers.get("location") ?? "";
    expect(location).toContain("/cms/login");
    // searchParams encodes the value, so assert the decoded contract.
    expect(new URL(location).searchParams.get("redirect")).toBe(
      "/cms/dashboard",
    );
  });

  it("allows the request through with the default admin session cookie", async () => {
    const { proxy } = await import("@/proxy");

    const response = await proxy(
      buildRequest("/cms/dashboard", "web-cms-admin-session=1", undefined, CMS_ORIGIN),
    );

    expect(response.headers.get("location")).toBeNull();
  });

  it("rejects the legacy parent-domain session cookie", async () => {
    const { proxy } = await import("@/proxy");

    const response = await proxy(
      buildRequest("/cms/dashboard", "web-cms-session=legacy", undefined, CMS_ORIGIN),
    );

    expect(response.status).toBe(307);
    expect(response.headers.get("location") ?? "").toContain("/cms/login");
  });

  it("expires legacy cookies on a CMS document redirect", async () => {
    const { proxy } = await import("@/proxy");

    const response = await proxy(buildRequest(
      "/cms/dashboard",
      "web-cms-session=legacy",
      { accept: "text/html", "sec-fetch-dest": "document" },
      CMS_ORIGIN,
    ));
    const setCookie = (response.headers.get("set-cookie") ?? "").toLowerCase();

    expect(response.status).toBe(307);
    expect(setCookie.match(/web-cms-session=;/g)).toHaveLength(2);
    expect(setCookie.match(/xsrf-token=;/g)).toHaveLength(2);
    expect(setCookie).not.toContain("web-cms-admin-session=");
  });

  it("never treats the legacy cookie as the active session when configured", async () => {
    process.env.SESSION_COOKIE = "web-cms-session";
    const { proxy } = await import("@/proxy");

    const response = await proxy(
      buildRequest("/cms/dashboard", "web-cms-session=legacy", undefined, CMS_ORIGIN),
    );

    expect(response.status).toBe(307);
    expect(response.headers.get("location") ?? "").toContain("/cms/login");
  });

  it("serves public requests sent to a configured public alias", async () => {
    process.env.FRONTEND_PUBLIC_HOST_ALIASES = "test.pn-tanahgrogot.go.id";
    const { proxy } = await import("@/proxy");

    const response = await proxy(
      buildRequest("/berita", undefined, undefined, "https://test.pn-tanahgrogot.go.id"),
    );

    // Passes through (no restrictive 404 and no redirect away from the alias).
    expect(response.status).toBe(200);
    expect(response.headers.get("location")).toBeNull();
  });

  it.each([
    ["public", "https://pn-tanahgrogot.go.id", "/"],
    ["CMS", "https://admin.pn-tanahgrogot.go.id", "/cms/login"],
  ])("expires legacy session and XSRF cookies on %s responses", async (_host, origin, pathname) => {
    const { proxy } = await import("@/proxy");

    const response = await proxy(buildRequest(
      pathname,
      undefined,
      { accept: "text/html", "sec-fetch-dest": "document" },
      origin,
    ));
    const setCookie = (response.headers.get("set-cookie") ?? "").toLowerCase();
    const cookies = setCookie.split(/, (?=[!#$%&'*+\-.^_`|~0-9a-z]+=)/i);
    const sessionCookies = cookies.filter((cookie) => cookie.startsWith("web-cms-session="));
    const xsrfCookies = cookies.filter((cookie) => cookie.startsWith("xsrf-token="));

    expect(sessionCookies).toHaveLength(2);
    expect(xsrfCookies).toHaveLength(2);
    expect(setCookie).not.toContain("web-cms-admin-session=");
    expect(sessionCookies.every((cookie) => cookie.includes("max-age=0"))).toBe(true);
    expect(xsrfCookies.every((cookie) => cookie.includes("max-age=0"))).toBe(true);
    expect(sessionCookies.every((cookie) => cookie.includes("expires=thu, 01 jan 1970"))).toBe(true);
    expect(xsrfCookies.every((cookie) => cookie.includes("expires=thu, 01 jan 1970"))).toBe(true);
    expect(sessionCookies.some((cookie) => cookie.includes("domain=.pn-tanahgrogot.go.id"))).toBe(true);
    expect(xsrfCookies.some((cookie) => cookie.includes("domain=.pn-tanahgrogot.go.id"))).toBe(true);
    expect(sessionCookies.some((cookie) => !cookie.includes("domain="))).toBe(true);
    expect(xsrfCookies.some((cookie) => !cookie.includes("domain="))).toBe(true);
    expect(sessionCookies.every((cookie) => cookie.includes("path=/") && cookie.includes("secure"))).toBe(true);
    expect(xsrfCookies.every((cookie) => cookie.includes("path=/") && cookie.includes("secure"))).toBe(true);
  });

  it("does not add legacy cookie cleanup headers to static assets", async () => {
    const { proxy } = await import("@/proxy");

    const response = await proxy(buildRequest(
      "/_next/static/chunk.css",
      undefined,
      { accept: "text/css", "sec-fetch-dest": "style" },
      "https://pn-tanahgrogot.go.id",
    ));

    expect(response.headers.get("set-cookie")).toBeNull();
  });

  it("does not add legacy cookie cleanup headers to RSC navigations", async () => {
    const { proxy } = await import("@/proxy");

    const response = await proxy(buildRequest(
      "/cms/dashboard",
      undefined,
      { accept: "*/*", rsc: "1" },
      "https://admin.pn-tanahgrogot.go.id",
    ));

    expect(response.headers.get("set-cookie")).toBeNull();
  });

  it("uses the canonical cookie when SESSION_COOKIE is noncanonical", async () => {
    process.env.SESSION_COOKIE = "custom-session";
    const { proxy } = await import("@/proxy");

    const response = await proxy(
      buildRequest("/cms/dashboard", "web-cms-admin-session=1", undefined, CMS_ORIGIN),
    );

    expect(response.headers.get("location")).toBeNull();
  });

  it("rejects a noncanonical configured session cookie", async () => {
    process.env.SESSION_COOKIE = "custom-session";
    const { proxy } = await import("@/proxy");

    const response = await proxy(
      buildRequest("/cms/dashboard", "custom-session=1", undefined, CMS_ORIGIN),
    );

    expect(response.status).toBe(307);
    expect(response.headers.get("location") ?? "").toContain("/cms/login");
  });

  it("binds the cookie name at module load, so later env changes require a module reset", async () => {
    // Imported while SESSION_COOKIE is unset → binds to the admin-cookie fallback.
    const { proxy } = await import("@/proxy");

    // Mutating the env after import has no effect until the module is reloaded.
    process.env.SESSION_COOKIE = "custom-session";

    const response = await proxy(
      buildRequest("/cms/dashboard", "web-cms-admin-session=1", undefined, CMS_ORIGIN),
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

      const response = await proxy(
        buildRequest(pathname, undefined, undefined, CMS_ORIGIN),
      );

      expect(response.headers.get("cache-control")).toBe(
        "private, no-store, max-age=0, must-revalidate",
      );
      // Public-proxy no-store headers are NOT applied to CMS responses.
      expect(response.headers.get("cdn-cache-control")).toBeNull();
    },
  );
});

describe("proxy maintenance no-store headers", () => {
  it.each([PUBLIC_ORIGIN, CMS_ORIGIN])("keeps maintenance rewrites on configured origin %s without provider permissions", async (origin) => {
    process.env.BACKEND_API_BASE_URL = "http://stub.local/api/v1/public";
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("", { status: 503 })));
    const { proxy } = await import("@/proxy");
    const request = new NextRequest("http://internal-node:3188/hubungi-kami", {
      headers: { host: new URL(origin).host },
    });
    // The CMS request must use a CMS-served path to reach its maintenance check.
    const cmsRequest = new NextRequest("http://internal-node:3188/cms/login", {
      headers: { host: new URL(origin).host },
    });

    try {
      const response = await proxy(origin === CMS_ORIGIN ? cmsRequest : request);

      expect(response.headers.get("x-middleware-rewrite")).toBe(`${origin}/maintenance`);
      const policy = response.headers.get("content-security-policy");
      expect(policy).toContain("script-src 'self'");
      expect(policy).not.toContain("cdn.gtranslate.net");
      expect(policy).not.toContain("translate-pa.googleapis.com");
      expect(response.headers.get("cache-control")).toContain("no-store");
    } finally {
      vi.unstubAllGlobals();
    }
  });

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

/**
 * Host routing. The frontend serves two origins from one application: the
 * published public site and the credentialed CMS. Every routing decision is
 * derived from the CONFIGURED hosts and the raw `Host` header — never from a
 * forwarded-host value, which an untrusted client can set.
 */
describe("proxy host routing", () => {
  it("uses a temporary no-store redirect across the CMS trust boundary", async () => {
    const { proxy } = await import("@/proxy");
    const response = await proxy(buildRequest("/cms/login"));

    expect(response.status).toBe(307);
    expect(response.headers.get("cache-control")).toContain("no-store");
    expect(response.headers.get("location")).toBe(`${CMS_ORIGIN}/cms/login`);
  });

  it("does not serve the CMS when production host identities collide", async () => {
    vi.stubEnv("NODE_ENV", "production");
    process.env.CMS_FRONTEND_URL = PUBLIC_ORIGIN;
    const { proxy } = await import("@/proxy");
    const response = await proxy(buildRequest("/cms/login"));

    expect(response.status).toBe(404);
    expect(response.headers.get("content-security-policy")).toContain("default-src 'none'");
  });

  it("redirects /cms on the public host to the CMS host, preserving path and query", async () => {
    const { proxy } = await import("@/proxy");

    const response = await proxy(buildRequest("/cms/dashboard/posts?tab=posts"));

    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe(
      "https://admin.pn-tanahgrogot.go.id/cms/dashboard/posts?tab=posts",
    );
  });

  it("redirects the bare /cms on the public host to the CMS host", async () => {
    const { proxy } = await import("@/proxy");

    const response = await proxy(buildRequest("/cms"));

    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe(
      "https://admin.pn-tanahgrogot.go.id/cms",
    );
  });

  it("serves /cms on the CMS host without redirecting", async () => {
    const { proxy } = await import("@/proxy");

    const response = await proxy(
      buildRequest("/cms/login", undefined, undefined, CMS_ORIGIN),
    );

    expect(response.headers.get("location")).toBeNull();
  });

  it("redirects the CMS host root to /cms/login", async () => {
    const { proxy } = await import("@/proxy");

    const response = await proxy(buildRequest("/", undefined, undefined, CMS_ORIGIN));

    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe(
      "https://admin.pn-tanahgrogot.go.id/cms/login",
    );
  });

  it("redirects a public content route on the CMS host to the public host", async () => {
    const { proxy } = await import("@/proxy");

    const response = await proxy(
      buildRequest("/berita?page=2", undefined, undefined, CMS_ORIGIN),
    );

    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe(
      "https://pn-tanahgrogot.go.id/berita?page=2",
    );
  });

  it.each([
    "/_next/static/chunk.js",
    "/_next/image",
    "/assets/pn-tanah-grogot-logo.png",
    "/pdf.worker.min.js",
    "/maintenance",
    "/api/attachment/attachments/report.pdf",
  ])("keeps the runtime path %s on the CMS host", async (pathname) => {
    const { proxy } = await import("@/proxy");

    const response = await proxy(
      buildRequest(pathname, undefined, undefined, CMS_ORIGIN),
    );

    expect(response.headers.get("location")).toBeNull();
  });

  it("denies the public API namespace on the CMS host with a restrictive 404", async () => {
    const { proxy } = await import("@/proxy");

    const response = await proxy(
      buildRequest("/api/public/health", undefined, undefined, CMS_ORIGIN),
    );

    expect(response.status).toBe(404);
    expect(response.headers.get("content-security-policy")).toContain("default-src 'none'");
  });

  it("serves the public API namespace on the public host", async () => {
    const { proxy } = await import("@/proxy");

    const response = await proxy(buildRequest("/api/public/health"));

    expect(response.headers.get("location")).toBeNull();
  });

  it.each([PUBLIC_ORIGIN, CMS_ORIGIN])("serves the same-origin maintenance health alias on %s", async (origin) => {
    const { proxy } = await import("@/proxy");
    const response = await proxy(buildRequest("/api/health", undefined, undefined, origin));

    expect(response.status).toBe(200);
    expect(response.headers.get("location")).toBeNull();
    expect(response.headers.get("x-middleware-next")).toBe("1");
  });

  it("returns a restrictive minimal 404 for an unknown host", async () => {
    const { proxy } = await import("@/proxy");

    const response = await proxy(
      buildRequest("/berita", undefined, undefined, "https://evil.test"),
    );

    expect(response.status).toBe(404);
    expect(response.headers.get("content-security-policy")).toContain("default-src 'none'");
    expect(response.headers.get("x-content-type-options")).toBe("nosniff");
    expect(await response.text()).toBe("Not Found");
  });

  it("returns a restrictive minimal 404 when the Host header is missing", async () => {
    const { proxy } = await import("@/proxy");

    const request = new NextRequest(new URL("/berita", PUBLIC_ORIGIN));
    const response = await proxy(request);

    expect(response.status).toBe(404);
    expect(response.headers.get("content-security-policy")).toContain("default-src 'none'");
  });

  it("never trusts a forwarded host value for routing", async () => {
    const { proxy } = await import("@/proxy");

    const response = await proxy(buildRequest("/berita", undefined, {
      "x-forwarded-host": "admin.pn-tanahgrogot.go.id",
    }));

    // Still the public host: no redirect to the CMS host.
    expect(response.headers.get("location")).toBeNull();
    expect(response.status).not.toBe(308);
  });

  it("canonicalizes the www alias to the public apex", async () => {
    const { proxy } = await import("@/proxy");

    const response = await proxy(
      buildRequest("/berita?page=2", undefined, undefined, "https://www.pn-tanahgrogot.go.id"),
    );

    expect(response.status).toBe(308);
    expect(response.headers.get("location")).toBe(
      "https://pn-tanahgrogot.go.id/berita?page=2",
    );
  });

  it("serves the www host when it IS the configured public host", async () => {
    process.env.FRONTEND_URL = "https://www.example.test";
    const { proxy } = await import("@/proxy");

    const response = await proxy(
      buildRequest("/berita", undefined, undefined, "https://www.example.test"),
    );

    expect(response.headers.get("location")).toBeNull();
  });

  it("serves /cms on the public host in single-host mode (local development)", async () => {
    vi.stubEnv("NODE_ENV", "development");
    process.env.FRONTEND_URL = "http://localhost:3000";
    process.env.CMS_FRONTEND_URL = "http://localhost:3000";
    const { proxy } = await import("@/proxy");

    const response = await proxy(buildRequest("/cms/login", undefined, undefined, "http://localhost:3000"));

    expect(response.headers.get("location")).toBeNull();
  });

  it("denies /cms on the public host when no CMS origin is configured", async () => {
    process.env.CMS_FRONTEND_URL = "";
    const { proxy } = await import("@/proxy");

    const response = await proxy(buildRequest("/cms/login"));

    expect(response.status).toBe(404);
    expect(response.headers.get("content-security-policy")).toContain("default-src 'none'");
  });

  it("keeps the CMS session gate on the CMS host after the host split", async () => {
    const { proxy } = await import("@/proxy");

    const response = await proxy(
      buildRequest("/cms/dashboard", undefined, undefined, CMS_ORIGIN),
    );

    expect(response.status).toBe(307);
    const location = new URL(response.headers.get("location") ?? "");
    expect(location.origin).toBe(CMS_ORIGIN);
    expect(location.pathname).toBe("/cms/login");
    expect(location.searchParams.get("redirect")).toBe("/cms/dashboard");
  });

  it.each([
    ["www host //evil.test", "https://www.pn-tanahgrogot.go.id", "//evil.test"],
    ["cms host //evil.test", CMS_ORIGIN, "//evil.test"],
    ["cms host /\\evil.test", CMS_ORIGIN, "/\\evil.test"],
  ])("blocks open redirect on %s with fail-closed 404", async (_label, origin, rawPath) => {
    const { proxy } = await import("@/proxy");
    const req = new NextRequest(`${origin}${rawPath}`, {
      headers: { host: new URL(origin).host },
    });

    const response = await proxy(req);

    expect(response.status).toBe(404);
    expect(response.headers.get("location")).toBeNull();
  });

  it("attaches per-request nonce CSP without unsafe-inline on CMS and dynamic routes in production", async () => {
    vi.stubEnv("NODE_ENV", "production");
    const { proxy } = await import("@/proxy");

    const cmsLogin = await proxy(buildRequest("/cms/login", undefined, undefined, CMS_ORIGIN));
    const cmsLoginSecond = await proxy(buildRequest("/cms/login", undefined, undefined, CMS_ORIGIN));
    const cmsDashboard = await proxy(
      buildRequest("/cms/dashboard", "web-cms-admin-session=1", undefined, CMS_ORIGIN),
    );
    const searchRes = await proxy(buildRequest("/pencarian", undefined, undefined, PUBLIC_ORIGIN));
    const previewRes = await proxy(buildRequest("/preview/posts/12", undefined, undefined, PUBLIC_ORIGIN));
    const staticPublic = await proxy(buildRequest("/berita", undefined, undefined, PUBLIC_ORIGIN));

    for (const [label, res] of [
      ["cms login", cmsLogin],
      ["cms dashboard", cmsDashboard],
      ["pencarian", searchRes],
      ["preview", previewRes],
    ] as const) {
      const csp = res.headers.get("content-security-policy") ?? "";
      const scriptSrc = csp.split("; ").find((d) => d.startsWith("script-src ")) ?? "";
      expect(scriptSrc, label).toMatch(/'nonce-[A-Za-z0-9+/=]+'/);
      expect(scriptSrc, label).toContain("'strict-dynamic'");
      expect(scriptSrc, label).not.toContain("'unsafe-inline'");
      expect(res.headers.get("x-middleware-request-content-security-policy"), label).toBe(csp);
      expect(res.headers.get("x-middleware-request-x-nonce"), label).toBeTruthy();
    }

    expect(cmsLogin.headers.get("x-middleware-request-x-nonce")).not.toBe(
      cmsLoginSecond.headers.get("x-middleware-request-x-nonce"),
    );
    expect(cmsDashboard.headers.get("content-security-policy")).not.toContain("cdn.gtranslate.net");
    expect(previewRes.headers.get("content-security-policy")).not.toContain("cdn.gtranslate.net");
    expect(searchRes.headers.get("content-security-policy")).toContain("cdn.gtranslate.net");
    expect(staticPublic.headers.get("content-security-policy")).toBeNull();
  });

  it("applies strict nonce CSP without unsafe-inline on maintenance rewrites in production", async () => {
    vi.stubEnv("NODE_ENV", "production");
    process.env.BACKEND_API_BASE_URL = "http://backend.invalid/api/v1/public";
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(JSON.stringify({ maintenance: true }), { status: 200 })),
    );

    const { proxy } = await import("@/proxy");
    const response = await proxy(buildRequest("/berita", undefined, undefined, PUBLIC_ORIGIN));

    const csp = response.headers.get("content-security-policy") ?? "";
    const scriptSrc = csp.split("; ").find((d) => d.startsWith("script-src ")) ?? "";
    expect(scriptSrc).toMatch(/'nonce-[A-Za-z0-9+/=]+'/);
    expect(scriptSrc).toContain("'strict-dynamic'");
    expect(scriptSrc).not.toContain("'unsafe-inline'");
    expect(csp).not.toContain("cdn.gtranslate.net");
    expect(response.headers.get("x-middleware-request-content-security-policy")).toBe(csp);

    vi.unstubAllGlobals();
  });
});
