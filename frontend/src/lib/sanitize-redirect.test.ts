import { describe, expect, it } from "vitest";

import { sanitizeRedirect } from "@/lib/sanitize-redirect";

describe("sanitizeRedirect", () => {
  it("keeps in-app /cms paths", () => {
    expect(sanitizeRedirect("/cms/dashboard/posts")).toBe("/cms/dashboard/posts");
  });

  it("rejects protocol-relative URLs", () => {
    expect(sanitizeRedirect("//evil.com")).toBe("/cms/dashboard");
  });

  it("rejects absolute URLs", () => {
    expect(sanitizeRedirect("https://evil.com")).toBe("/cms/dashboard");
    expect(sanitizeRedirect("http://evil.com")).toBe("/cms/dashboard");
  });

  it("rejects relative paths outside /cms", () => {
    expect(sanitizeRedirect("/admin")).toBe("/cms/dashboard");
    expect(sanitizeRedirect("/")).toBe("/cms/dashboard");
  });

  it("falls back for null/undefined/empty", () => {
    expect(sanitizeRedirect(null)).toBe("/cms/dashboard");
    expect(sanitizeRedirect(undefined)).toBe("/cms/dashboard");
    expect(sanitizeRedirect("")).toBe("/cms/dashboard");
  });
});
