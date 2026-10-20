import { describe, expect, it } from "vitest";

import nextConfig from "./next.config";
import {
  GT_PROVIDER_CSP_REQUIREMENTS,
  translationCspSourcePatterns,
} from "./src/lib/gtranslate";

describe("next.config worker MIME rule (KL-002)", () => {
  it("serves the pdf.js worker with a JavaScript Content-Type", async () => {
    const loadHeaders = nextConfig.headers;
    expect(typeof loadHeaders).toBe("function");
    if (!loadHeaders) throw new Error("next.config.ts must export headers()");

    const rules = await loadHeaders();
    const rule = rules.find((entry) => entry.source === "/pdf.worker.min.js");

    expect(rule).toBeDefined();
    const contentType = rule?.headers.find(
      (header) => header.key.toLowerCase() === "content-type",
    );
    expect(contentType?.value).toBe("text/javascript");
  });
});

describe("GTranslate CSP route scope", () => {
  it("grants provider origins to public routes only, not the catch-all policy", async () => {
    const loadHeaders = nextConfig.headers;
    if (!loadHeaders) throw new Error("next.config.ts must export headers()");

    const rules = await loadHeaders();
    const translatedSources = translationCspSourcePatterns();
    const policyFor = (source: string) => rules
      .find((entry) => entry.source === source)
      ?.headers.find((header) => header.key.toLowerCase() === "content-security-policy")?.value;
    const fallbackPolicy = policyFor("/:path*");

    const providerRules = rules.filter((entry) => entry.headers.some((header) =>
      header.key.toLowerCase() === "content-security-policy"
      && (header.value.includes(GT_PROVIDER_CSP_REQUIREMENTS.scriptSrc[0])
        || header.value.includes(GT_PROVIDER_CSP_REQUIREMENTS.connectSrc[0])),
    ));
    expect(providerRules.map((entry) => entry.source)).toEqual(translatedSources);
    for (const rule of providerRules) {
      const policy = rule.headers.find((header) => header.key.toLowerCase() === "content-security-policy")?.value;
      expect(policy).toContain(GT_PROVIDER_CSP_REQUIREMENTS.scriptSrc[0]);
      expect(policy).toContain(GT_PROVIDER_CSP_REQUIREMENTS.connectSrc[0]);
      expect(rule.source).not.toMatch(/^\/(?:cms|preview|api)(?:\/|$)/);
    }
    expect(fallbackPolicy).toBeDefined();
    expect(fallbackPolicy).not.toContain(GT_PROVIDER_CSP_REQUIREMENTS.scriptSrc[0]);
    expect(fallbackPolicy).not.toContain(GT_PROVIDER_CSP_REQUIREMENTS.connectSrc[0]);

    const privateRulesWithProvider = rules.filter((entry) =>
      (entry.source.startsWith("/cms") || entry.source.startsWith("/preview"))
      && entry.headers.some((header) =>
        header.key.toLowerCase() === "content-security-policy"
        && (header.value.includes(GT_PROVIDER_CSP_REQUIREMENTS.scriptSrc[0])
          || header.value.includes(GT_PROVIDER_CSP_REQUIREMENTS.connectSrc[0])),
      ),
    );
    expect(privateRulesWithProvider).toEqual([]);
  });
});
