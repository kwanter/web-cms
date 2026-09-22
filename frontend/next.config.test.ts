import { describe, expect, it } from "vitest";

import nextConfig from "./next.config";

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
