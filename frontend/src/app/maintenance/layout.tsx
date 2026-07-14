import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Pemeliharaan - PN Tanah Grogot",
  robots: {
    index: false,
    follow: false,
  },
};

/**
 * Maintenance must never enter a shared cache (Next Full Route Cache, CDN, or
 * reverse proxy). Dynamic rendering plus explicit no-store headers cover HTML,
 * RSC, prefetch, and HEAD variants under both /maintenance and rewritten URLs.
 */
export const dynamic = "force-dynamic";

export default function MaintenanceLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
