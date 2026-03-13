import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { PublicChrome } from "@/components/public-chrome";

vi.mock("next/navigation", () => ({
  usePathname: () => "/berita",
}));

vi.mock("@/components/visitor-tracker", () => ({
  VisitorTracker: () => null,
}));

describe("public chrome", () => {
  it("renders nested header navigation and footer links", () => {
    render(
      <PublicChrome
        settings={{
          title: "PN Tanah Grogot",
          formalTitle: "Mahkamah Agung",
          tagline: "Portal publik",
          phone: "(0543) 21012",
          email: "pn@example.test",
          address: "Jl. Sudirman",
          serviceHours: "08.00 - 16.00 WITA",
          officeHoursText: "",
          sidebarNotes: "",
          waNumber: "",
          socialLinks: {},
          footerLinks: {},
          footerAphLinks: {},
          footerContactItems: {},
          footerMapEmbed: "",
          sidebarLinks: {},
          maklumatAssets: {},
          accessibilityDefaults: {},
          visitorStats: {
            total: 10,
            today: 1,
            week: 3,
            month: 8,
          },
        }}
        headerMenu={[
          {
            label: "Publikasi",
            href: "/berita",
            children: [
              {
                label: "Pengumuman",
                href: "/pengumuman",
              },
              {
                label: "Portal Eksternal",
                href: "https://example.test",
                target: "_blank",
              },
            ],
          },
        ]}
        footerMenu={[
          {
            label: "Hubungi Kami",
            href: "/hubungi-kami",
          },
        ]}
      >
        <div>Konten</div>
      </PublicChrome>,
    );

    expect(screen.getByRole("link", { name: "Publikasi" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Pengumuman" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Portal Eksternal" })).toHaveAttribute("target", "_blank");
    expect(screen.getAllByRole("link", { name: "Hubungi Kami" })).toHaveLength(2);
  });
});
