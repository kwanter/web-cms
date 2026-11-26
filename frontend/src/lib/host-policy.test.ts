import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  classifyHost,
  cmsHostRoute,
  cmsHostUrl,
  hostGroupMatchValue,
  normalizeHostHeader,
  publicCmsAction,
  publicHostUrl,
  readHostPolicy,
} from "@/lib/host-policy";

const PUBLIC_ORIGIN = "https://pn-tanahgrogot.go.id";
const CMS_ORIGIN = "https://admin.pn-tanahgrogot.go.id";

beforeEach(() => {
  vi.stubEnv("FRONTEND_URL", PUBLIC_ORIGIN);
  vi.stubEnv("CMS_FRONTEND_URL", CMS_ORIGIN);
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("host header normalization", () => {
  it("strips the port and lowercases the host", () => {
    expect(normalizeHostHeader("PN-TanahGrogot.go.id:8080")).toBe("pn-tanahgrogot.go.id");
    expect(normalizeHostHeader("  pn-tanahgrogot.go.id  ")).toBe("pn-tanahgrogot.go.id");
  });

  it("rejects a missing or malformed host", () => {
    expect(normalizeHostHeader(null)).toBeNull();
    expect(normalizeHostHeader(undefined)).toBeNull();
    expect(normalizeHostHeader("")).toBeNull();
    expect(normalizeHostHeader("   ")).toBeNull();
    expect(normalizeHostHeader("evil.test/path")).toBeNull();
    expect(normalizeHostHeader("user@evil.test")).toBeNull();
    expect(normalizeHostHeader("evil..test")).toBeNull();
  });

  it.each([
    "pn-tanahgrogot.go.id:invalid",
    "pn-tanahgrogot.go.id:443:evil.test",
    "pn-tanahgrogot.go.id:",
    "pn-tanahgrogot.go.id:99999",
    "[not-an-ip]:3000",
    "[::1]:invalid",
  ])("rejects malformed authority %s", (value) => {
    expect(normalizeHostHeader(value)).toBeNull();
    expect(classifyHost(value)).toBe("unknown");
  });
});

describe("host policy", () => {
  it("derives the public host, the CMS host and the www alias from configuration", () => {
    const policy = readHostPolicy();

    expect(policy.publicOrigin).toBe(PUBLIC_ORIGIN);
    expect(policy.publicHost).toBe("pn-tanahgrogot.go.id");
    expect(policy.cmsOrigin).toBe(CMS_ORIGIN);
    expect(policy.cmsHost).toBe("admin.pn-tanahgrogot.go.id");
    expect(policy.wwwHost).toBe("www.pn-tanahgrogot.go.id");
  });

  it("does not derive a www alias from a host that already is the www host", () => {
    vi.stubEnv("FRONTEND_URL", "https://www.example.test");
    const policy = readHostPolicy();

    expect(policy.wwwHost).toBeNull();
    expect(policy.publicHost).toBe("www.example.test");
  });

  it("does not derive a www alias from a single-label development host", () => {
    vi.stubEnv("FRONTEND_URL", "http://localhost:3000");
    const policy = readHostPolicy();

    expect(policy.publicHost).toBe("localhost");
    expect(policy.wwwHost).toBeNull();
  });

  it("classifies the configured hosts exactly and everything else as unknown", () => {
    const policy = readHostPolicy();

    expect(classifyHost("pn-tanahgrogot.go.id", policy)).toBe("public");
    expect(classifyHost("admin.pn-tanahgrogot.go.id", policy)).toBe("cms");
    expect(classifyHost("www.pn-tanahgrogot.go.id", policy)).toBe("www");
    expect(classifyHost("pn-tanahgrogot.go.id:443", policy)).toBe("public");
    expect(classifyHost("api.pn-tanahgrogot.go.id", policy)).toBe("unknown");
    expect(classifyHost("pn-tanahgrogot.go.id.evil.test", policy)).toBe("unknown");
    expect(classifyHost("", policy)).toBe("unknown");
    expect(classifyHost(null, policy)).toBe("unknown");
  });

  it("treats the CMS host as unknown when no CMS origin is configured", () => {
    vi.stubEnv("CMS_FRONTEND_URL", "");
    const policy = readHostPolicy();

    expect(policy.cmsHost).toBeNull();
    expect(classifyHost("admin.pn-tanahgrogot.go.id", policy)).toBe("unknown");
    expect(classifyHost("pn-tanahgrogot.go.id", policy)).toBe("public");
  });

  it("fails closed when production CMS and public hosts collide", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("CMS_FRONTEND_URL", PUBLIC_ORIGIN);
    const policy = readHostPolicy();

    expect(classifyHost("pn-tanahgrogot.go.id", policy)).toBe("unknown");
    expect(publicCmsAction(policy)).toBe("deny");
  });

  it("never enables shared-host mode for a non-loopback development host", () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("CMS_FRONTEND_URL", PUBLIC_ORIGIN);
    const policy = readHostPolicy();

    expect(classifyHost("pn-tanahgrogot.go.id", policy)).toBe("unknown");
    expect(publicCmsAction(policy)).toBe("deny");
  });
});

describe("public host aliases", () => {
  it("defaults to no aliases when the env var is unset", () => {
    const policy = readHostPolicy();

    expect(policy.publicAliases).toEqual([]);
  });

  it("parses, trims and lowercases a comma-separated alias list", () => {
    vi.stubEnv("FRONTEND_PUBLIC_HOST_ALIASES", " TEST.pn-tanahgrogot.go.id , staging2.example.test ");
    const policy = readHostPolicy();

    expect(policy.publicAliases).toEqual(["test.pn-tanahgrogot.go.id", "staging2.example.test"]);
  });

  it("drops malformed entries instead of failing the whole list", () => {
    vi.stubEnv("FRONTEND_PUBLIC_HOST_ALIASES", "test.pn-tanahgrogot.go.id, evil.test/path, ,user@evil.test");
    const policy = readHostPolicy();

    expect(policy.publicAliases).toEqual(["test.pn-tanahgrogot.go.id"]);
  });

  it("drops entries that collide with the public, www or CMS host (fail closed)", () => {
    vi.stubEnv(
      "FRONTEND_PUBLIC_HOST_ALIASES",
      "pn-tanahgrogot.go.id, www.pn-tanahgrogot.go.id, admin.pn-tanahgrogot.go.id, test.pn-tanahgrogot.go.id",
    );
    const policy = readHostPolicy();

    expect(policy.publicAliases).toEqual(["test.pn-tanahgrogot.go.id"]);
  });

  it("classifies a configured alias as public and other hosts as unknown", () => {
    vi.stubEnv("FRONTEND_PUBLIC_HOST_ALIASES", "test.pn-tanahgrogot.go.id");
    const policy = readHostPolicy();

    expect(classifyHost("test.pn-tanahgrogot.go.id", policy)).toBe("public");
    expect(classifyHost("test.pn-tanahgrogot.go.id:443", policy)).toBe("public");
    expect(classifyHost("other.pn-tanahgrogot.go.id", policy)).toBe("unknown");
    expect(classifyHost("test.pn-tanahgrogot.go.id.evil.test", policy)).toBe("unknown");
  });
});

describe("host group match values", () => {
  it("escapes a single host exactly like hostMatchValue", () => {
    expect(hostGroupMatchValue(["pn-tanahgrogot.go.id"])).toBe("pn-tanahgrogot\\.go\\.id");
  });

  it("builds an alternation for multiple hosts", () => {
    expect(hostGroupMatchValue(["pn-tanahgrogot.go.id", "test.pn-tanahgrogot.go.id"]))
      .toBe("(?:pn-tanahgrogot\\.go\\.id|test\\.pn-tanahgrogot\\.go\\.id)");
  });

  it("returns null for an empty or all-invalid group", () => {
    expect(hostGroupMatchValue([])).toBeNull();
    expect(hostGroupMatchValue([null, undefined, ""])).toBeNull();
  });
});

describe("public host CMS policy", () => {
  it("redirects /cms to the CMS host when the CMS lives on its own host", () => {
    expect(publicCmsAction(readHostPolicy())).toBe("redirect");
  });

  it("serves /cms on the same host in single-host mode (local development)", () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("FRONTEND_URL", "http://localhost:3000");
    vi.stubEnv("CMS_FRONTEND_URL", "http://localhost:3000");
    expect(publicCmsAction(readHostPolicy())).toBe("serve");
  });

  it("denies /cms on the public host when no CMS origin is configured", () => {
    vi.stubEnv("CMS_FRONTEND_URL", "");
    expect(publicCmsAction(readHostPolicy())).toBe("deny");
  });
});

describe("CMS host path routing", () => {
  it("serves the CMS paths and the runtime/static paths", () => {
    for (const pathname of [
      "/cms",
      "/cms/login",
      "/cms/dashboard/posts",
      "/_next/static/chunk.js",
      "/_next/image",
      "/assets/pn-tanah-grogot-logo.png",
      "/pdf.worker.min.js",
      "/maintenance",
      "/api/attachment/attachments/report.pdf",
      "/api/health",
    ]) {
      expect(cmsHostRoute(pathname), pathname).toBe("serve");
    }
  });

  it("denies the public API namespace on the CMS host", () => {
    expect(cmsHostRoute("/api/public")).toBe("deny");
    expect(cmsHostRoute("/api/public/health")).toBe("deny");
    expect(cmsHostRoute("/api/public/rss")).toBe("deny");
  });

  it("redirects every public content route to the public host", () => {
    for (const pathname of [
      "/",
      "/berita",
      "/berita/putusan-terbaru",
      "/artikel",
      "/preview/posts/12",
      "/api/visitors",
    ]) {
      expect(cmsHostRoute(pathname), pathname).toBe("redirect-public");
    }
  });

  it("does not treat a lookalike prefix as a served path", () => {
    expect(cmsHostRoute("/cmsx")).toBe("redirect-public");
    expect(cmsHostRoute("/api/publicx/health")).toBe("redirect-public");
    expect(cmsHostRoute("/_nextx/static")).toBe("redirect-public");
  });

  it("rejects protocol-relative and backslash open-redirect targets", () => {
    const policy = readHostPolicy();
    for (const badPath of ["//evil.test", "/\\evil.test", "///evil.test", "https://evil.test"]) {
      expect(publicHostUrl(badPath, "", policy), badPath).toBeNull();
      expect(cmsHostUrl(badPath, "", policy), badPath).toBeNull();
    }
    expect(publicHostUrl("/berita", "?page=2", policy)?.toString()).toBe(
      `${PUBLIC_ORIGIN}/berita?page=2`,
    );
    expect(cmsHostUrl("/cms/login", "", policy)?.toString()).toBe(
      `${CMS_ORIGIN}/cms/login`,
    );
  });
});
