import { describe, expect, it } from "vitest";

import { getBrowserBackendOrigin } from "./api-config";
import { contentSecurityPolicy } from "./csp-headers";
import { EMBED_HOSTS } from "./embed-hosts";
import { GT_PROVIDER_CSP_REQUIREMENTS } from "./gtranslate";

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
  it("allows provider origins only when explicitly requested and in their directives", () => {
    const base = contentSecurityPolicy(true);
    const translated = contentSecurityPolicy(true, { allowInPageTranslation: true });
    const translatedConnect = translated.split("; ").find((value) => value.startsWith("connect-src "));

    expect(base).not.toContain("cdn.gtranslate.net");
    expect(base).not.toContain("translate-pa.googleapis.com");
    expect(translated).toContain("script-src 'self' 'unsafe-inline' https://cdn.gtranslate.net");
    expect(translatedConnect).toContain("'self'");
    expect(translatedConnect).toContain(GT_PROVIDER_CSP_REQUIREMENTS.connectSrc[0]);
    expect(translated).not.toContain("'unsafe-eval'");
    expect(translated.match(/https:\/\/cdn\.gtranslate\.net/g)).toHaveLength(1);
    expect(translated.match(/https:\/\/translate-pa\.googleapis\.com/g)).toHaveLength(1);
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
  const directive = policy.split("; ").find((d) => d.startsWith("frame-src"));

  expect(directive).toBeDefined();

  return directive!
    .split(" ")
    .filter((source) => source.startsWith("https://"))
    .map((source) => source.replace("https://", ""));
}

describe("CSP frame-src vs EMBED_HOSTS", () => {
  it.each([false, true])("covers exactly EMBED_HOSTS (isProduction=%s)", (isProduction) => {
    const hosts = frameSrcHosts(contentSecurityPolicy(isProduction));

    expect(new Set(hosts)).toEqual(new Set([...EMBED_HOSTS]));
  });

  it("permits player.vimeo.com embeds", () => {
    expect(frameSrcHosts(contentSecurityPolicy(true))).toContain("player.vimeo.com");
  });

  it("generates an identical frame-src in both branches", () => {
    const frameSrc = (policy: string) => policy.split("; ").find((d) => d.startsWith("frame-src"));

    expect(frameSrc(contentSecurityPolicy(false))).toBe(frameSrc(contentSecurityPolicy(true)));
  });
});

function mediaSrcDirective(policy: string): string {
  const directive = policy.split("; ").find((d) => d.startsWith("media-src"));

  expect(directive).toBeDefined();

  return directive!;
}

describe("CSP media-src for gallery video playback", () => {
  it.each([false, true])(
    "restricts media-src to 'self' plus browser backend origin (isProduction=%s)",
    (isProduction) => {
      const origin = getBrowserBackendOrigin();
      const directive = mediaSrcDirective(contentSecurityPolicy(isProduction));

      expect(directive).toBe(`media-src 'self' ${origin}`);
      expect(directive.split(" ")).not.toContain("https:");
      expect(directive).not.toContain("*");
    },
  );
});
