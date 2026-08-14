import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

/**
 * Proves public route classification without requiring a production build:
 * - public layout exports literal revalidate = 60
 * - status exports revalidate = 30
 * - content slug routes export generateStaticParams() { return []; }
 * - search, jadwal-sidang, signed previews are force-dynamic
 * - maintenance is force-dynamic
 */
describe("public route classification", () => {
  const root = process.cwd();

  function read(rel: string) {
    return readFileSync(path.join(root, rel), "utf8");
  }

  it("public layout owns literal 60-second ISR", () => {
    const src = read("src/app/(public)/layout.tsx");
    expect(src).toMatch(/export const revalidate = 60/);
    // Must be a literal, not a computed expression
    expect(src).not.toMatch(/export const revalidate = [^0-9]/);
  });

  it("status is allowed 30-second ISR", () => {
    expect(read("src/app/(public)/status/page.tsx")).toMatch(
      /export const revalidate = 30/,
    );
  });

  it("content slug routes are on-demand ISR", () => {
    // halaman keeps its bespoke static-page detail route.
    const halaman = read("src/app/(public)/halaman/[slug]/page.tsx");
    expect(halaman).toMatch(/export function generateStaticParams/);
    expect(halaman).toMatch(/return \[\]/);

    // The nine post categories share the factory; the ISR contract lives there.
    const factory = read("src/app/(public)/_shared/create-post-detail-page.tsx");
    expect(factory).toMatch(/generateStaticParams: \(\) => \[\]/);

    const routes = [
      "artikel",
      "berita",
      "kegiatan",
      "lelang",
      "liputan",
      "pengumuman",
      "prestasi",
      "relaas",
      "ucapan",
    ];
    for (const route of routes) {
      const src = read(`src/app/(public)/${route}/[slug]/page.tsx`);
      expect(src, route).toMatch(/createPostDetailPage\(/);
      expect(src, route).toMatch(/generateStaticParams/);
    }
  });

  it("query and signed-preview routes are intentionally dynamic", () => {
    const files = [
      "src/app/(public)/pencarian/page.tsx",
      "src/app/(public)/jadwal-sidang/page.tsx",
      "src/app/(public)/preview/posts/[id]/page.tsx",
      "src/app/(public)/preview/pages/[id]/page.tsx",
    ];
    for (const f of files) {
      expect(read(f), f).toMatch(/export const dynamic = ["']force-dynamic["']/);
    }
  });

  it("maintenance is dynamic (non-cacheable)", () => {
    expect(read("src/app/maintenance/layout.tsx")).toMatch(
      /export const dynamic = ["']force-dynamic["']/,
    );
  });

  it("public layout does not convert ApiAuthError into redirect", () => {
    const src = read("src/app/(public)/layout.tsx");
    expect(src).not.toMatch(/redirect\(/);
    expect(src).not.toMatch(/ApiAuthError/);
  });
});
