import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn() }),
}));

describe("Public /status page diagnostic redaction", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.resetModules();
  });

  it("omits deploy SHA, infrastructure drivers, queue counts, disk paths, and raw error strings from public HTML", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({
        ok: true,
        status: 200,
        json: async () => ({
          app: {
            name: "PN Tanah Grogot CMS",
            version: "1.22.6",
            environment: "production",
            maintenance: false,
          },
          deploy: {
            at: "2026-11-26T00:00:00Z",
            sha: "deadbeef123456secretsha",
            by: "deploy-bot",
          },
          db: {
            status: "unhealthy",
            driver: "mysql",
            error: "SQLSTATE[HY000] secret-db-host.internal",
          },
          cache: {
            status: "unhealthy",
            driver: "redis",
            error: "Connection refused tcp://10.0.0.5:6379",
          },
          queue: {
            connection: "database",
            pending: 42,
            failed: 3,
          },
          disk: {
            status: "healthy",
            path: "/home/pntanahf/backend/storage",
            free_gb: 12.5,
            total_gb: 50,
            percent_used: 75,
            error: "Disk stat failed at /var/www/secret",
          },
        }),
      })),
    );

    const { default: StatusPage } = await import("./page");
    const html = renderToStaticMarkup(await StatusPage());

    expect(html).toContain("Status Sistem");
    expect(html).not.toContain("deadbeef123456secretsha");
    expect(html).not.toContain("secret-db-host.internal");
    expect(html).not.toContain("10.0.0.5:6379");
    expect(html).not.toContain("/home/pntanahf/backend/storage");
    expect(html).not.toContain("/var/www/secret");
    expect(html).not.toContain("Driver:");
    expect(html).not.toContain("Koneksi:");
    expect(html).not.toContain("12.5 GB");
  });
});
