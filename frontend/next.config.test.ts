import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  GT_PROVIDER_CSP_REQUIREMENTS,
  TRANSLATION_ALLOWED_PATH_PREFIXES,
  TRANSLATION_DENIED_PATH_PREFIXES,
  translationCspSourcePatterns,
} from "./src/lib/gtranslate";

const PUBLIC_HOST = "pn-tanahgrogot.go.id";
const CMS_HOST = "admin.pn-tanahgrogot.go.id";
const PUBLIC_MEDIA_ORIGIN = "https://api.pn-tanahgrogot.go.id";
const ADMIN_API_ORIGIN = "https://admin-api.pn-tanahgrogot.go.id";

type HeaderRule = {
  source: string;
  has?: Array<{ type: string; value?: string }>;
  headers: Array<{ key: string; value: string }>;
};

beforeEach(() => {
  vi.resetModules();
  vi.stubEnv("FRONTEND_URL", `https://${PUBLIC_HOST}`);
  vi.stubEnv("CMS_FRONTEND_URL", `https://${CMS_HOST}`);
  vi.stubEnv("NEXT_PUBLIC_PUBLIC_MEDIA_BASE_URL", PUBLIC_MEDIA_ORIGIN);
  vi.stubEnv("NEXT_PUBLIC_BACKEND_API_BASE_URL", `${ADMIN_API_ORIGIN}/api/v1`);
});

afterEach(() => {
  vi.unstubAllEnvs();
});

async function loadRules(): Promise<HeaderRule[]> {
  const { default: nextConfig } = await import("./next.config");
  const loadHeaders = nextConfig.headers;
  if (!loadHeaders) throw new Error("next.config.ts must export headers()");
  return (await loadHeaders()) as HeaderRule[];
}

/**
 * Convert a Next `source` path pattern into a matcher. Only the subset of
 * patterns this config uses is supported (`:path*`, `:path`, literals) — the
 * point is to assert the INTENT of the rule matrix, not to re-implement
 * Next's router.
 */
function sourceMatches(source: string, pathname: string): boolean {
  const pattern = source
    .split("/")
    .map((segment) => {
      if (segment === ":path*") return "(?:[^/]+(?:/[^/]+)*)?";
      if (segment === ":path") return "[^/]+";
      return segment.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    })
    .join("/");
  return new RegExp(`^${pattern}$`).test(pathname);
}

function hostMatches(rule: HeaderRule, host: string): boolean {
  if (!rule.has || rule.has.length === 0) return true;
  return rule.has.every((condition) => {
    if (condition.type !== "host") return true;
    const value = condition.value ?? "";
    return new RegExp(`^${value}$`).test(host);
  });
}

/** The effective Content-Security-Policy for a (host, path) pair. */
function effectivePolicy(rules: HeaderRule[], host: string, pathname: string): string {
  let policy = "";
  for (const rule of rules) {
    if (!sourceMatches(rule.source, pathname)) continue;
    if (!hostMatches(rule, host)) continue;
    for (const header of rule.headers) {
      if (header.key.toLowerCase() === "content-security-policy") {
        policy = header.value;
      }
    }
  }
  return policy;
}

function sources(policy: string, name: string): string[] {
  const found = policy.split("; ").find((value) => value.startsWith(`${name} `));
  expect(found, `${name} directive must exist in: ${policy}`).toBeDefined();
  return found!.replace(/;$/, "").split(" ").slice(1);
}

describe("next.config worker MIME rule (KL-002)", () => {
  it("serves the pdf.js worker with a JavaScript Content-Type", async () => {
    const rules = await loadRules();
    const rule = rules.find((entry) => entry.source === "/pdf.worker.min.js");

    expect(rule).toBeDefined();
    const contentType = rule?.headers.find(
      (header) => header.key.toLowerCase() === "content-type",
    );
    expect(contentType?.value).toBe("text/javascript");
  });
});

describe("next.config host-scoped CSP matrix", () => {
  it("grants neither provider nor admin API trust when production host identities collide", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("CMS_FRONTEND_URL", `https://${PUBLIC_HOST}`);
    const rules = await loadRules();
    for (const path of ["/", "/berita", "/cms/login"]) {
      const policy = effectivePolicy(rules, PUBLIC_HOST, path);

      expect(policy).not.toContain(ADMIN_API_ORIGIN);
      expect(policy).not.toContain(GT_PROVIDER_CSP_REQUIREMENTS.scriptSrc[0]);
      expect(policy).not.toContain(GT_PROVIDER_CSP_REQUIREMENTS.connectSrc[0]);
    }
    expect(rules.some((rule) => rule.has?.some((condition) => condition.type === "host"))).toBe(false);
  });

  it("uses strict production CSP and HSTS across the split host matrix", async () => {
    vi.stubEnv("NODE_ENV", "production");
    const rules = await loadRules();

    for (const host of [PUBLIC_HOST, CMS_HOST, "unknown.example.test"]) {
      const policy = effectivePolicy(rules, host, "/berita/item");

      expect(policy).not.toContain("'unsafe-eval'");
      expect(policy).not.toContain("http://localhost");
      expect(policy).not.toContain("http://127.0.0.1");
    }
    expect(rules.some((rule) => rule.headers.some((header) =>
      header.key === "Strict-Transport-Security" && header.value === "max-age=63072000; includeSubDomains; preload",
    ))).toBe(true);
  });

  it("grants the provider origins to the public host on the allowlisted routes only", async () => {
    const rules = await loadRules();

    for (const pattern of translationCspSourcePatterns()) {
      const base = pattern.replace("/:path*", "");
      const pathname = base === "/" ? "/" : `${base}/contoh`;
      const policy = effectivePolicy(rules, PUBLIC_HOST, pathname);

      expect(policy, pathname).toContain(GT_PROVIDER_CSP_REQUIREMENTS.scriptSrc[0]);
      expect(policy, pathname).toContain(GT_PROVIDER_CSP_REQUIREMENTS.connectSrc[0]);
    }
  });

  it("never grants the provider origins on the denied public routes", async () => {
    const rules = await loadRules();

    for (const prefix of TRANSLATION_DENIED_PATH_PREFIXES) {
      for (const pathname of [prefix, `${prefix}/apa-saja`]) {
        const policy = effectivePolicy(rules, PUBLIC_HOST, pathname);

        expect(policy, pathname).not.toContain(GT_PROVIDER_CSP_REQUIREMENTS.scriptSrc[0]);
        expect(policy, pathname).not.toContain(GT_PROVIDER_CSP_REQUIREMENTS.connectSrc[0]);
      }
    }
  });

  it("never grants the provider origins on the CMS host", async () => {
    const rules = await loadRules();

    for (const pathname of [
      "/",
      "/cms/login",
      "/cms/dashboard",
      "/berita",
      "/preview/posts/12",
      "/maintenance",
      "/api/public/health",
    ]) {
      const policy = effectivePolicy(rules, CMS_HOST, pathname);

      expect(policy, pathname).not.toContain(GT_PROVIDER_CSP_REQUIREMENTS.scriptSrc[0]);
      expect(policy, pathname).not.toContain(GT_PROVIDER_CSP_REQUIREMENTS.connectSrc[0]);
    }
  });

  it("never grants the provider origins on an unknown host", async () => {
    const rules = await loadRules();
    const policy = effectivePolicy(rules, "evil.test", "/berita");

    expect(policy).not.toContain(GT_PROVIDER_CSP_REQUIREMENTS.scriptSrc[0]);
    expect(policy).not.toContain(GT_PROVIDER_CSP_REQUIREMENTS.connectSrc[0]);
  });

  it("keeps the public connect-src free of the CMS admin API origin", async () => {
    const rules = await loadRules();
    const policy = effectivePolicy(rules, PUBLIC_HOST, "/berita");

    expect(sources(policy, "connect-src")).toContain("'self'");
    expect(sources(policy, "connect-src")).not.toContain(ADMIN_API_ORIGIN);
  });

  it("allows the CMS host to reach only its own admin API", async () => {
    const rules = await loadRules();
    const policy = effectivePolicy(rules, CMS_HOST, "/cms/dashboard");

    expect(sources(policy, "connect-src")).toContain(ADMIN_API_ORIGIN);
    expect(sources(policy, "connect-src")).not.toContain(PUBLIC_MEDIA_ORIGIN);
  });

  it("allows the public media origin for public video and PDF frames", async () => {
    const rules = await loadRules();
    const policy = effectivePolicy(rules, PUBLIC_HOST, "/berita");

    expect(sources(policy, "media-src")).toContain(PUBLIC_MEDIA_ORIGIN);
    expect(sources(policy, "frame-src")).toContain(PUBLIC_MEDIA_ORIGIN);
  });

  it("allows local video blobs for poster capture only on the CMS host", async () => {
    const rules = await loadRules();
    const path = "/cms/dashboard/gallery/new-single";
    const cms = effectivePolicy(rules, CMS_HOST, path);

    expect(sources(cms, "media-src")).toContain("blob:");
    expect(sources(cms, "script-src")).not.toContain("blob:");
    for (const host of [PUBLIC_HOST, "unknown.test"]) {
      expect(sources(effectivePolicy(rules, host, path), "media-src")).not.toContain("blob:");
    }
  });

  it("allows the CMS host to preview public media and admin-API media", async () => {
    const rules = await loadRules();
    const policy = effectivePolicy(rules, CMS_HOST, "/cms/dashboard");

    expect(sources(policy, "media-src")).toContain(PUBLIC_MEDIA_ORIGIN);
    expect(sources(policy, "media-src")).toContain(ADMIN_API_ORIGIN);
    expect(sources(policy, "frame-src")).toContain(PUBLIC_MEDIA_ORIGIN);
    expect(sources(policy, "frame-src")).toContain(ADMIN_API_ORIGIN);
  });

  it("grants an unknown host neither the admin API nor the public media origin", async () => {
    const rules = await loadRules();
    const policy = effectivePolicy(rules, "evil.test", "/berita");

    expect(sources(policy, "connect-src")).not.toContain(ADMIN_API_ORIGIN);
    expect(sources(policy, "connect-src")).not.toContain(PUBLIC_MEDIA_ORIGIN);
    expect(sources(policy, "media-src")).not.toContain(PUBLIC_MEDIA_ORIGIN);
  });

  it("keeps the base policy from intersecting the host-scoped policies", async () => {
    const rules = await loadRules();
    const pathRules = rules.filter((rule) => rule.source === "/:path*");

    /** True when the rule's host condition matches this host exactly. */
    const targetsHost = (rule: HeaderRule, host: string): boolean =>
      Boolean(
        rule.has?.length &&
          rule.has.every(
            (condition) =>
              condition.type === "host" &&
              new RegExp(`^${condition.value ?? ""}$`).test(host),
          ),
      );

    const baseRule = pathRules.find((rule) => !targetsHost(rule, PUBLIC_HOST));
    const publicRule = pathRules.find((rule) => targetsHost(rule, PUBLIC_HOST));
    const cmsRule = pathRules.find((rule) => targetsHost(rule, CMS_HOST));

    expect(baseRule).toBeDefined();
    expect(publicRule).toBeDefined();
    expect(cmsRule).toBeDefined();

    // The base rule must not target either configured host, and must not
    // target an unknown host either (it is the "everything else" rule).
    expect(targetsHost(baseRule!, PUBLIC_HOST)).toBe(false);
    expect(targetsHost(baseRule!, CMS_HOST)).toBe(false);

    // The host-scoped rules are declared after the base rule.
    const baseIndex = rules.indexOf(baseRule!);
    expect(rules.indexOf(publicRule!)).toBeGreaterThan(baseIndex);
    expect(rules.indexOf(cmsRule!)).toBeGreaterThan(baseIndex);
  });

  it("scopes every provider rule to the public host", async () => {
    const rules = await loadRules();
    const providerRules = rules.filter((rule) =>
      rule.headers.some(
        (header) =>
          header.key.toLowerCase() === "content-security-policy" &&
          (header.value.includes(GT_PROVIDER_CSP_REQUIREMENTS.scriptSrc[0]) ||
            header.value.includes(GT_PROVIDER_CSP_REQUIREMENTS.connectSrc[0])),
      ),
    );

    expect(providerRules.length).toBeGreaterThan(0);
    for (const rule of providerRules) {
      expect(rule.source).not.toMatch(/^\/(?:cms|preview|api|maintenance)(?:\/|$)/);
      expect(
        rule.has?.some((condition) => condition.type === "host" && condition.value?.includes("pn-tanahgrogot")),
        rule.source,
      ).toBe(true);
    }
  });

  it("keeps the translation route list and the runtime allowlist in sync", async () => {
    const rules = await loadRules();
    const providerSources = rules
      .filter((rule) =>
        rule.headers.some(
          (header) =>
            header.key.toLowerCase() === "content-security-policy" &&
            header.value.includes(GT_PROVIDER_CSP_REQUIREMENTS.scriptSrc[0]),
        ),
      )
      .map((rule) => rule.source);

    expect(providerSources).toEqual(translationCspSourcePatterns());
    for (const prefix of TRANSLATION_ALLOWED_PATH_PREFIXES) {
      expect(providerSources).toContain(`${prefix}/:path*`);
    }
  });
});
