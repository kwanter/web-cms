import { describe, expect, it } from "vitest";

import { getBrowserBackendOrigin } from "./api-config";
import { contentSecurityPolicy } from "./csp-headers";
import { EMBED_HOSTS } from "./embed-hosts";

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
