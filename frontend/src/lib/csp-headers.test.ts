import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  contentSecurityPolicy,
  defaultDenyContentSecurityPolicy,
  generateCspNonce,
  isNonceCspPath,
} from "./csp-headers";
import { EMBED_HOSTS } from "./embed-hosts";
import { GT_PROVIDER_CSP_REQUIREMENTS } from "./gtranslate";

const PUBLIC_MEDIA_ORIGIN = "https://api.pn-tanahgrogot.go.id";
const ADMIN_API_ORIGIN = "https://api.admin.pn-tanahgrogot.go.id";

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_PUBLIC_MEDIA_BASE_URL", PUBLIC_MEDIA_ORIGIN);
  vi.stubEnv("NEXT_PUBLIC_BACKEND_API_BASE_URL", `${ADMIN_API_ORIGIN}/api/v1`);
});

afterEach(() => {
  vi.unstubAllEnvs();
});

function directive(policy: string, name: string): string {
  const found = policy.split("; ").find((value) => value.startsWith(`${name} `));
  expect(found, `${name} directive must exist`).toBeDefined();
  return found!.replace(/;$/, "");
}

function sources(policy: string, name: string): string[] {
  return directive(policy, name).split(" ").slice(1);
}

describe("CSP local image previews", () => {
  it.each([false, true])("allows blob URLs only for images (isProduction=%s)", (isProduction) => {
    const directives = contentSecurityPolicy(isProduction).split(";").map((value) => value.trim()).filter(Boolean);
    const imageDirective = directives.find((value) => value.startsWith("img-src "));

    expect(imageDirective?.split(" ")).toEqual(["img-src", "'self'", "data:", "https:", "blob:"]);
    for (const directive of directives.filter((value) => !value.startsWith("img-src "))) {
      expect(directive.split(" "), directive).not.toContain("blob:");
    }
  });
});

describe("CSP GTranslate origins", () => {
  it("allows provider origins only on the public scope when explicitly requested", () => {
    const base = contentSecurityPolicy(true);
    const translated = contentSecurityPolicy(true, {
      scope: "public",
      allowInPageTranslation: true,
    });
    const translatedConnect = directive(translated, "connect-src");

    expect(base).not.toContain("cdn.gtranslate.net");
    expect(base).not.toContain("translate-pa.googleapis.com");
    expect(translated).toContain("script-src 'self' 'unsafe-inline' https://cdn.gtranslate.net");
    expect(translatedConnect).toContain("'self'");
    expect(translatedConnect).toContain(GT_PROVIDER_CSP_REQUIREMENTS.connectSrc[0]);
    expect(translated).not.toContain("'unsafe-eval'");
    expect(translated.match(/https:\/\/cdn\.gtranslate\.net/g)).toHaveLength(1);
    expect(translated.match(/https:\/\/translate-pa\.googleapis\.com/g)).toHaveLength(1);
  });

  it("never grants the provider origins to the CMS scope or the default scope", () => {
    for (const scope of ["cms", "default"] as const) {
      const policy = contentSecurityPolicy(true, {
        scope,
        allowInPageTranslation: true,
      });

      expect(policy, scope).not.toContain("cdn.gtranslate.net");
      expect(policy, scope).not.toContain("translate-pa.googleapis.com");
    }
  });
});

describe("CSP host scopes", () => {
  it("allows the Cloudflare beacon only as a script on static public production pages", () => {
    const beacon = "https://static.cloudflareinsights.com";
    for (const allowInPageTranslation of [false, true]) {
      const policy = contentSecurityPolicy(true, { scope: "public", allowInPageTranslation });
      expect(sources(policy, "script-src")).toContain(beacon);
      expect(directive(policy, "connect-src")).not.toContain("cloudflareinsights.com");
    }

    expect(contentSecurityPolicy(false, { scope: "public" })).not.toContain(beacon);
    expect(contentSecurityPolicy(true, { scope: "public", nonce: generateCspNonce() })).not.toContain(beacon);
    expect(contentSecurityPolicy(true, { scope: "cms" })).not.toContain(beacon);
    expect(contentSecurityPolicy(true, { scope: "default" })).not.toContain(beacon);
  });

  it("keeps the public connect-src free of the CMS admin API origin", () => {
    const policy = contentSecurityPolicy(true, { scope: "public" });
    const connect = sources(policy, "connect-src");

    expect(connect).toContain("'self'");
    expect(connect).not.toContain(ADMIN_API_ORIGIN);
    expect(connect).not.toContain(PUBLIC_MEDIA_ORIGIN);
  });

  it("allows the CMS scope to reach only its own admin API", () => {
    const policy = contentSecurityPolicy(true, { scope: "cms" });
    const connect = sources(policy, "connect-src");

    expect(connect).toContain("'self'");
    expect(connect).toContain(ADMIN_API_ORIGIN);
    expect(connect).not.toContain(PUBLIC_MEDIA_ORIGIN);
    expect(connect).not.toContain(GT_PROVIDER_CSP_REQUIREMENTS.connectSrc[0]);
  });

  it("keeps the default scope free of every trust grant", () => {
    const policy = contentSecurityPolicy(true, { scope: "default" });

    expect(sources(policy, "connect-src")).not.toContain(ADMIN_API_ORIGIN);
    expect(sources(policy, "connect-src")).not.toContain(PUBLIC_MEDIA_ORIGIN);
    expect(sources(policy, "media-src")).not.toContain(PUBLIC_MEDIA_ORIGIN);
    expect(sources(policy, "media-src")).not.toContain(ADMIN_API_ORIGIN);
    expect(policy).not.toContain("cdn.gtranslate.net");
  });

  it("allows the public media origin for public video playback and PDF frames", () => {
    const policy = contentSecurityPolicy(true, { scope: "public" });

    expect(sources(policy, "media-src")).toContain(PUBLIC_MEDIA_ORIGIN);
    expect(sources(policy, "frame-src")).toContain(PUBLIC_MEDIA_ORIGIN);
    expect(sources(policy, "media-src")).not.toContain(ADMIN_API_ORIGIN);
    expect(sources(policy, "frame-src")).not.toContain(ADMIN_API_ORIGIN);
  });

  it("allows the CMS scope to preview public media and admin-API media", () => {
    const policy = contentSecurityPolicy(true, { scope: "cms" });

    expect(sources(policy, "media-src")).toContain(PUBLIC_MEDIA_ORIGIN);
    expect(sources(policy, "media-src")).toContain(ADMIN_API_ORIGIN);
    expect(sources(policy, "frame-src")).toContain(PUBLIC_MEDIA_ORIGIN);
    expect(sources(policy, "frame-src")).toContain(ADMIN_API_ORIGIN);
  });

  it("never grants a wildcard, an unsafe-eval, or a provider image origin", () => {
    for (const scope of ["default", "public", "cms"] as const) {
      const policy = contentSecurityPolicy(true, { scope, allowInPageTranslation: scope === "public" });

      expect(policy, scope).not.toContain("*");
      expect(policy, scope).not.toContain("'unsafe-eval'");
      expect(sources(policy, "img-src"), scope).not.toContain("https://cdn.gtranslate.net");
      expect(sources(policy, "object-src"), scope).toEqual(["'none'"]);
    }
  });

  it("preserves the strict base policy in every scope", () => {
    for (const scope of ["default", "public", "cms"] as const) {
      const policy = contentSecurityPolicy(true, { scope });

      expect(directive(policy, "default-src"), scope).toBe("default-src 'self'");
      expect(directive(policy, "base-uri"), scope).toBe("base-uri 'self'");
      expect(directive(policy, "form-action"), scope).toBe("form-action 'self'");
      expect(directive(policy, "frame-ancestors"), scope).toBe("frame-ancestors 'self'");
      expect(directive(policy, "object-src"), scope).toBe("object-src 'none'");
      expect(directive(policy, "style-src"), scope).toBe(
        "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
      );
      expect(directive(policy, "font-src"), scope).toBe(
        "font-src 'self' https://fonts.gstatic.com",
      );
    }
  });
});

describe("CSP default-deny policy", () => {
  it("grants nothing at all", () => {
    const policy = defaultDenyContentSecurityPolicy();

    expect(policy).toContain("default-src 'none'");
    expect(policy).toContain("script-src 'none'");
    expect(policy).toContain("style-src 'none'");
    expect(policy).toContain("connect-src 'none'");
    expect(policy).toContain("frame-ancestors 'none'");
    expect(policy).toContain("object-src 'none'");
    expect(policy).not.toContain("'self'");
    expect(policy).not.toContain("*");
  });
});

/**
 * Drift tripwire (audit 2026-09-05 T2): EMBED_HOSTS is the single product
 * allowlist; the CSP frame-src directive must be generated from exactly that
 * set. Historically the sanitizer's allowlist and frame-src were hand-synced
 * and vimeo drifted out of frame-src, silently frame-blocking embeds that
 * passed validation.
 */
function frameSrcHosts(policy: string): string[] {
  const found = directive(policy, "frame-src");

  return found
    .split(" ")
    .filter((source) => source.startsWith("https://"))
    .map((source) => source.replace("https://", ""));
}

describe("CSP frame-src vs EMBED_HOSTS", () => {
  it.each([false, true])("covers exactly EMBED_HOSTS in the default scope (isProduction=%s)", (isProduction) => {
    const hosts = frameSrcHosts(contentSecurityPolicy(isProduction, { scope: "default" }));

    expect(new Set(hosts)).toEqual(new Set([...EMBED_HOSTS]));
  });

  it("adds Google Maps and the public media origin to the public scope", () => {
    const hosts = frameSrcHosts(contentSecurityPolicy(true, { scope: "public" }));
    const embedHosts = [...EMBED_HOSTS];

    for (const host of embedHosts) {
      expect(hosts, host).toContain(host);
    }
    expect(hosts.filter((host) => !embedHosts.includes(host))).toEqual([
      "www.google.com/maps",
      "api.pn-tanahgrogot.go.id",
    ]);
  });

  it("limits Google Maps framing to the public scope even without a media origin", () => {
    vi.stubEnv("NEXT_PUBLIC_PUBLIC_MEDIA_BASE_URL", "");
    expect(sources(contentSecurityPolicy(true, { scope: "public" }), "frame-src"))
      .toContain("https://www.google.com/maps");
    for (const scope of ["cms", "default"] as const) {
      expect(sources(contentSecurityPolicy(true, { scope }), "frame-src"))
        .not.toContain("https://www.google.com/maps");
    }
  });

  it("permits player.vimeo.com embeds", () => {
    expect(frameSrcHosts(contentSecurityPolicy(true, { scope: "public" }))).toContain("player.vimeo.com");
  });

  it("generates an identical frame-src in both branches", () => {
    const frameSrc = (policy: string) => directive(policy, "frame-src");

    expect(frameSrc(contentSecurityPolicy(false, { scope: "public" }))).toBe(
      frameSrc(contentSecurityPolicy(true, { scope: "public" })),
    );
  });
});

describe("ADR-004 tiered nonce CSP", () => {
  it("generates unique 128-bit base64 nonces", () => {
    const first = generateCspNonce();
    const second = generateCspNonce();

    expect(first).toMatch(/^[A-Za-z0-9+/]+={0,2}$/);
    expect(second).toMatch(/^[A-Za-z0-9+/]+={0,2}$/);
    expect(Buffer.from(first, "base64").byteLength).toBeGreaterThanOrEqual(16);
    expect(first).not.toBe(second);
  });

  it("classifies CMS and dynamic routes for nonce CSP while keeping static ISR routes excluded", () => {
    for (const path of [
      "/cms",
      "/cms/login",
      "/cms/dashboard/posts",
      "/maintenance",
      "/maintenance/status",
      "/pencarian",
      "/jadwal-sidang",
      "/preview/posts/42",
      "/preview/pages/7",
    ]) {
      expect(isNonceCspPath(path), path).toBe(true);
    }

    for (const path of [
      "/",
      "/berita",
      "/berita/putusan-terbaru",
      "/status",
      "/preview/404",
      "/_next/static/chunk.js",
      "/api/health",
    ]) {
      expect(isNonceCspPath(path), path).toBe(false);
    }
  });

  it("replaces unsafe-inline with nonce and strict-dynamic in production when given a valid nonce", () => {
    const nonce = "AbCdEf0123456789+/==";
    const cmsPolicy = contentSecurityPolicy(true, { scope: "cms", nonce });
    const cmsScripts = sources(cmsPolicy, "script-src");

    expect(cmsScripts).toEqual(["'self'", `'nonce-${nonce}'`, "'strict-dynamic'"]);
    expect(cmsScripts).not.toContain("'unsafe-inline'");
    expect(cmsScripts).not.toContain("'unsafe-eval'");

    const translatedDynamic = contentSecurityPolicy(true, {
      scope: "public",
      allowInPageTranslation: true,
      nonce,
    });
    const publicScripts = sources(translatedDynamic, "script-src");
    expect(publicScripts).toContain(`'nonce-${nonce}'`);
    expect(publicScripts).toContain("'strict-dynamic'");
    expect(publicScripts).toContain("https://cdn.gtranslate.net");
    expect(publicScripts).not.toContain("'unsafe-inline'");
  });

  it("ignores malformed nonces and keeps unsafe-inline/unsafe-eval in development", () => {
    const malformed = contentSecurityPolicy(true, {
      scope: "cms",
      nonce: "bad nonce; script-src 'unsafe-inline'",
    });
    expect(sources(malformed, "script-src")).not.toContain("'strict-dynamic'");
    expect(sources(malformed, "script-src")).toContain("'unsafe-inline'");

    const devPolicy = contentSecurityPolicy(false, {
      scope: "cms",
      nonce: "AbCdEf0123456789+/==",
    });
    expect(sources(devPolicy, "script-src")).toContain("'unsafe-inline'");
    expect(sources(devPolicy, "script-src")).toContain("'unsafe-eval'");
  });
});
