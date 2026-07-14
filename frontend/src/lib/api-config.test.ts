import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

import { afterEach, beforeEach, describe, expect, it } from "vitest";

import {
  ApiConfigError,
  SERVER_API_SUFFIX,
  BROWSER_API_SUFFIX,
  getBackendOrigin,
  getBrowserApiBase,
  getBrowserBackendOrigin,
  getFrontendOrigin,
  getServerApiBase,
  isServerApiConfigured,
  resolveBrowserMediaUrl,
  resolveMediaUrl,
  resolveServerMediaUrl,
  shouldEmitValidationFixture,
} from "@/lib/api-config";

const ENV_KEYS = [
  "BACKEND_API_BASE_URL",
  "NEXT_PUBLIC_BACKEND_API_BASE_URL",
  "NEXT_PUBLIC_BACKEND_URL",
  "BACKEND_API_SHARED_SECRET",
  "FRONTEND_URL",
  "NEXT_PHASE",
  "CI",
  "CI_ALLOW_EMPTY_CMS_PRERENDER",
] as const;

const ORIGINAL: Record<string, string | undefined> = {};
for (const key of ENV_KEYS) ORIGINAL[key] = process.env[key];

beforeEach(() => {
  for (const key of ENV_KEYS) delete process.env[key];
});

afterEach(() => {
  for (const key of ENV_KEYS) {
    if (ORIGINAL[key] === undefined) delete process.env[key];
    else process.env[key] = ORIGINAL[key];
  }
});

describe("server API base resolver", () => {
  it("returns the configured base with trailing slashes normalized", () => {
    process.env.BACKEND_API_BASE_URL =
      "https://api.example.com/api/v1/public///";
    expect(getServerApiBase()).toBe(
      "https://api.example.com/api/v1/public",
    );
  });

  it("falls back to the inert loopback default when unset", () => {
    expect(getServerApiBase()).toBe(`http://localhost:8000${SERVER_API_SUFFIX}`);
  });

  it("rejects a value missing the /api/v1/public suffix without echoing it", () => {
    process.env.BACKEND_API_BASE_URL = "https://api.example.com/api/v1";
    expect(() => getServerApiBase()).toThrow(ApiConfigError);
    expect(() => getServerApiBase()).toThrow(/must end with "\/api\/v1\/public"/);
    try {
      getServerApiBase();
    } catch (err) {
      expect(String(err)).not.toContain("https://api.example.com/api/v1");
    }
  });

  it("rejects a non-absolute value without echoing the raw input", () => {
    const raw = "api.example.com/api/v1/public";
    process.env.BACKEND_API_BASE_URL = raw;
    expect(() => getServerApiBase()).toThrow(/absolute http\(s\) URL/);
    try {
      getServerApiBase();
    } catch (err) {
      expect(String(err)).not.toContain(raw);
    }
  });

  it("rejects a value with a query string without echoing it", () => {
    const raw = "https://api.example.com/api/v1/public?token=secret-xyz";
    process.env.BACKEND_API_BASE_URL = raw;
    expect(() => getServerApiBase()).toThrow(/query or fragment/);
    try {
      getServerApiBase();
    } catch (err) {
      expect(String(err)).not.toContain("secret-xyz");
      expect(String(err)).not.toContain(raw);
    }
  });

  it("rejects credentials in the URL without echoing userinfo", () => {
    const raw = "https://user:p4ssw0rd@api.example.com/api/v1/public";
    process.env.BACKEND_API_BASE_URL = raw;
    expect(() => getServerApiBase()).toThrow(/must not include credentials/);
    try {
      getServerApiBase();
    } catch (err) {
      expect(String(err)).not.toContain("p4ssw0rd");
      expect(String(err)).not.toContain("user:");
      expect(String(err)).not.toContain(raw);
    }
  });

  it("isServerApiConfigured reflects whether the env is set", () => {
    expect(isServerApiConfigured()).toBe(false);
    process.env.BACKEND_API_BASE_URL = "https://api.example.com/api/v1/public";
    expect(isServerApiConfigured()).toBe(true);
  });
});

describe("browser API base resolver", () => {
  it("normalizes trailing slashes and enforces the /api/v1 suffix", () => {
    process.env.NEXT_PUBLIC_BACKEND_API_BASE_URL =
      "https://api.example.com/api/v1/";
    expect(getBrowserApiBase()).toBe("https://api.example.com/api/v1");
  });

  it("falls back to the inert loopback default when unset", () => {
    expect(getBrowserApiBase()).toBe(`http://localhost:8000${BROWSER_API_SUFFIX}`);
  });

  it("rejects the server-only /api/v1/public suffix on the browser base without echoing it", () => {
    process.env.NEXT_PUBLIC_BACKEND_API_BASE_URL =
      "https://api.example.com/api/v1/public";
    expect(() => getBrowserApiBase()).toThrow(/must end with "\/api\/v1", not "\/api\/v1\/public"/);
    try {
      getBrowserApiBase();
    } catch (err) {
      expect(String(err)).not.toContain("https://api.example.com");
    }
  });

  it("rejects a suffix that is neither /api/v1 nor /api/v1/public without echoing it", () => {
    process.env.NEXT_PUBLIC_BACKEND_API_BASE_URL =
      "https://api.example.com/api";
    expect(() => getBrowserApiBase()).toThrow(/must end with "\/api\/v1"/);
    try {
      getBrowserApiBase();
    } catch (err) {
      expect(String(err)).not.toContain("https://api.example.com/api");
    }
  });
});

describe("origin derivation", () => {
  it("derives server origin via new URL().origin", () => {
    process.env.BACKEND_API_BASE_URL =
      "https://api.example.com/api/v1/public";
    expect(getBackendOrigin()).toBe("https://api.example.com");
  });

  it("derives browser origin via new URL().origin", () => {
    process.env.NEXT_PUBLIC_BACKEND_API_BASE_URL =
      "https://api.example.com/api/v1";
    expect(getBrowserBackendOrigin()).toBe("https://api.example.com");
  });
});

describe("resolveMediaUrl matrix", () => {
  const ORIGIN = "https://api.example.com";

  it("leaves absolute http(s) URLs untouched", () => {
    expect(resolveMediaUrl(ORIGIN, "https://cdn.example.com/x.jpg")).toBe(
      "https://cdn.example.com/x.jpg",
    );
    expect(resolveMediaUrl(ORIGIN, "http://cdn.example.com/y.jpg")).toBe(
      "http://cdn.example.com/y.jpg",
    );
  });

  it("keeps frontend /assets/ paths frontend-relative", () => {
    expect(resolveMediaUrl(ORIGIN, "/assets/logo.png")).toBe("/assets/logo.png");
  });

  it("maps /storage/... to the backend origin", () => {
    expect(resolveMediaUrl(ORIGIN, "/storage/posts/a.jpg")).toBe(
      "https://api.example.com/storage/posts/a.jpg",
    );
  });

  it("maps storage/... (no leading slash) to the backend origin", () => {
    expect(resolveMediaUrl(ORIGIN, "storage/posts/a.jpg")).toBe(
      "https://api.example.com/storage/posts/a.jpg",
    );
  });

  it("maps bare media keys to backend storage", () => {
    expect(resolveMediaUrl(ORIGIN, "posts/a.jpg")).toBe(
      "https://api.example.com/storage/posts/a.jpg",
    );
  });

  it("passes other absolute paths through unchanged", () => {
    expect(resolveMediaUrl(ORIGIN, "/custom/path")).toBe("/custom/path");
  });

  it("returns null for empty/nullish input", () => {
    expect(resolveMediaUrl(ORIGIN, null)).toBeNull();
    expect(resolveMediaUrl(ORIGIN, undefined)).toBeNull();
    expect(resolveMediaUrl(ORIGIN, "")).toBeNull();
  });

  it("server and browser wrappers use their respective origins", () => {
    process.env.BACKEND_API_BASE_URL =
      "https://api.example.com/api/v1/public";
    process.env.NEXT_PUBLIC_BACKEND_API_BASE_URL =
      "https://api.example.com/api/v1";
    expect(resolveServerMediaUrl("posts/a.jpg")).toBe(
      "https://api.example.com/storage/posts/a.jpg",
    );
    expect(resolveBrowserMediaUrl("posts/a.jpg")).toBe(
      "https://api.example.com/storage/posts/a.jpg",
    );
  });
});

describe("validation-CI fixture gate (three conditions)", () => {
  const CONDITIONS: Array<[string, string]> = [
    ["NEXT_PHASE", "phase-production-build"],
    ["CI", "true"],
    ["CI_ALLOW_EMPTY_CMS_PRERENDER", "1"],
  ];

  it("emits fixtures only when all three conditions hold", () => {
    process.env.NEXT_PHASE = "phase-production-build";
    process.env.CI = "true";
    process.env.CI_ALLOW_EMPTY_CMS_PRERENDER = "1";
    expect(shouldEmitValidationFixture()).toBe(true);
  });

  // Every partial combination (any one condition removed) must fail closed.
  for (const [removedKey] of CONDITIONS) {
    it(`fails closed when ${removedKey} is missing`, () => {
      for (const [k, v] of CONDITIONS) process.env[k] = v;
      delete process.env[removedKey];
      expect(shouldEmitValidationFixture()).toBe(false);
    });
  }

  it("fails closed when none are set", () => {
    expect(shouldEmitValidationFixture()).toBe(false);
  });

  it("NEXT_PHASE alone never authorizes empty CMS data", () => {
    process.env.NEXT_PHASE = "phase-production-build";
    expect(shouldEmitValidationFixture()).toBe(false);
  });
});

describe("FRONTEND_URL is not used for API discovery", () => {
  it("a configured FRONTEND_URL does not change the server API base", () => {
    process.env.FRONTEND_URL = "https://www.example.com";
    // With no BACKEND_API_BASE_URL, resolver uses the loopback default —
    // never FRONTEND_URL.
    expect(getServerApiBase()).toBe(`http://localhost:8000${SERVER_API_SUFFIX}`);
  });

  it("getFrontendOrigin reports the frontend origin only", () => {
    expect(getFrontendOrigin()).toBeNull();
    process.env.FRONTEND_URL = "https://www.example.com/path?x=1";
    expect(getFrontendOrigin()).toBe("https://www.example.com");
  });
});

describe("direct env-reader discipline", () => {
  // Only the approved resolver/config modules may read backend API env vars
  // (and FRONTEND_URL) directly. Production src AND scripts must go through
  // api-config helpers. FRONTEND_URL reporting via getFrontendOrigin is fine;
  // direct process.env.FRONTEND_URL reads are not.
  const APPROVED = new Set([
    path.join("src", "lib", "api-config.ts"),
    path.join("src", "lib", "cms-transport.ts"),
  ]);
  const PATTERN =
    /process\.env\.(BACKEND_API_BASE_URL|NEXT_PUBLIC_BACKEND_API_BASE_URL|NEXT_PUBLIC_BACKEND_URL|BACKEND_API_SHARED_SECRET|FRONTEND_URL)/;

  function listTsFiles(dir: string, acc: string[] = []): string[] {
    if (!statSync(dir, { throwIfNoEntry: false })?.isDirectory()) return acc;
    for (const entry of readdirSync(dir)) {
      const full = path.join(dir, entry);
      const rel = path.relative(process.cwd(), full);
      if (statSync(full).isDirectory()) {
        listTsFiles(full, acc);
      } else if (
        (full.endsWith(".ts") || full.endsWith(".tsx")) &&
        !full.endsWith(".test.ts") &&
        !full.endsWith(".test.tsx")
      ) {
        acc.push(rel);
      }
    }
    return acc;
  }

  it("no production src or scripts read backend API env vars outside approved modules", () => {
    const offenders: string[] = [];
    const roots = [
      path.join(process.cwd(), "src"),
      path.join(process.cwd(), "scripts"),
    ];
    for (const root of roots) {
      for (const rel of listTsFiles(root)) {
        if (APPROVED.has(rel)) continue;
        const text = readFileSync(path.join(process.cwd(), rel), "utf8");
        if (PATTERN.test(text)) offenders.push(rel);
      }
    }
    expect(offenders).toEqual([]);
  });
});
