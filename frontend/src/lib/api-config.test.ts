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
  getCmsFrontendOrigin,
  getFrontendOrigin,
  getPublicMediaBase,
  getPublicMediaOrigin,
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
  "NEXT_PUBLIC_PUBLIC_MEDIA_BASE_URL",
  "BACKEND_API_SHARED_SECRET",
  "FRONTEND_URL",
  "CMS_FRONTEND_URL",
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
    process.env.NEXT_PUBLIC_PUBLIC_MEDIA_BASE_URL =
      "https://media.example.com";
    expect(resolveServerMediaUrl("posts/a.jpg")).toBe(
      "https://api.example.com/storage/posts/a.jpg",
    );
    // The browser media resolver is bound to the PUBLIC media base, not to
    // the browser/admin API base (CMS origin isolation, Ticket-008).
    expect(resolveBrowserMediaUrl("posts/a.jpg")).toBe(
      "https://media.example.com/storage/posts/a.jpg",
    );
  });
});

describe("public media base resolver", () => {
  it("resolves public storage paths through the explicit public media base, never the CMS admin API base", () => {
    process.env.NEXT_PUBLIC_BACKEND_API_BASE_URL =
      "https://admin-api.example.com/api/v1";
    process.env.NEXT_PUBLIC_PUBLIC_MEDIA_BASE_URL = "https://api.pn.example.com";

    // The CMS/admin browser API stays on the admin origin ...
    expect(getBrowserApiBase()).toBe("https://admin-api.example.com/api/v1");
    expect(getBrowserBackendOrigin()).toBe("https://admin-api.example.com");
    // ... while public media resolves on the public media origin.
    expect(getPublicMediaOrigin()).toBe("https://api.pn.example.com");
    expect(resolveBrowserMediaUrl("posts/a.jpg")).toBe(
      "https://api.pn.example.com/storage/posts/a.jpg",
    );
    expect(resolveBrowserMediaUrl("/storage/posts/a.jpg")).toBe(
      "https://api.pn.example.com/storage/posts/a.jpg",
    );
    expect(resolveBrowserMediaUrl("storage/posts/a.jpg")).toBe(
      "https://api.pn.example.com/storage/posts/a.jpg",
    );
  });

  it("normalizes a trailing slash on the public media base", () => {
    process.env.NEXT_PUBLIC_PUBLIC_MEDIA_BASE_URL = "https://api.pn.example.com/";
    expect(getPublicMediaBase()).toBe("https://api.pn.example.com");
    expect(getPublicMediaOrigin()).toBe("https://api.pn.example.com");
  });

  it("falls back to the inert loopback default when unset", () => {
    expect(getPublicMediaBase()).toBe("http://localhost:8000");
    expect(getPublicMediaOrigin()).toBe("http://localhost:8000");
  });

  it("rejects a non-absolute public media base without echoing it", () => {
    const raw = "api.pn.example.com";
    process.env.NEXT_PUBLIC_PUBLIC_MEDIA_BASE_URL = raw;

    expect(() => getPublicMediaBase()).toThrow(ApiConfigError);
    expect(() => getPublicMediaBase()).toThrow(/absolute http\(s\) URL/);
    try {
      getPublicMediaBase();
    } catch (err) {
      expect(String(err)).not.toContain(raw);
    }
  });

  it("rejects a public media base that carries a path (it is an origin, not an API base)", () => {
    const raw = "https://api.pn.example.com/api/v1";
    process.env.NEXT_PUBLIC_PUBLIC_MEDIA_BASE_URL = raw;

    expect(() => getPublicMediaBase()).toThrow(/origin/);
    try {
      getPublicMediaBase();
    } catch (err) {
      expect(String(err)).not.toContain(raw);
    }
  });

  it("rejects a public media base with credentials without echoing userinfo", () => {
    const raw = "https://user:p4ssw0rd@api.pn.example.com";
    process.env.NEXT_PUBLIC_PUBLIC_MEDIA_BASE_URL = raw;

    expect(() => getPublicMediaBase()).toThrow(ApiConfigError);
    try {
      getPublicMediaBase();
    } catch (err) {
      expect(String(err)).not.toContain("p4ssw0rd");
      expect(String(err)).not.toContain("user:");
    }
  });
});

describe("CMS frontend origin resolver", () => {
  it("reports the CMS frontend origin, and null when it is not configured", () => {
    expect(getCmsFrontendOrigin()).toBeNull();
    process.env.CMS_FRONTEND_URL = "https://admin.pn.example.com";
    expect(getCmsFrontendOrigin()).toBe("https://admin.pn.example.com");
  });

  it.each([
    "https://admin.pn.example.com/cms",
    "https://admin.pn.example.com?x=1",
    "https://admin.pn.example.com#fragment",
    "https://operator:secret@admin.pn.example.com",
  ])("rejects a CMS frontend URL that is not an exact origin: %s", (raw) => {
    process.env.CMS_FRONTEND_URL = raw;
    expect(getCmsFrontendOrigin()).toBeNull();
  });

  it("returns null for a malformed CMS frontend URL instead of throwing", () => {
    process.env.CMS_FRONTEND_URL = "not-a-url";
    expect(getCmsFrontendOrigin()).toBeNull();
    process.env.CMS_FRONTEND_URL = "ftp://admin.pn.example.com";
    expect(getCmsFrontendOrigin()).toBeNull();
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
    /process\.env\.(BACKEND_API_BASE_URL|NEXT_PUBLIC_BACKEND_API_BASE_URL|NEXT_PUBLIC_BACKEND_URL|NEXT_PUBLIC_PUBLIC_MEDIA_BASE_URL|BACKEND_API_SHARED_SECRET|FRONTEND_URL|CMS_FRONTEND_URL)/;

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
