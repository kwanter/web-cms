import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const BASE_URL = "http://localhost:3000";

const ORIGINAL_SESSION_COOKIE = process.env.SESSION_COOKIE;
const ORIGINAL_BACKEND_API_BASE_URL = process.env.BACKEND_API_BASE_URL;

/**
 * Build a NextRequest as the Next 16 middleware runtime would receive it.
 * Omitting `cookie` simulates a browser session with no session cookie set.
 */
function buildRequest(pathname: string, cookie?: string): NextRequest {
  const headers = new Headers();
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
