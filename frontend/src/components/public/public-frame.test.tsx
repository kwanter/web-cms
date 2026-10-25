import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { PublicBanner, ServiceGrid } from "@/components/public/public-frame";

import type { QuickLink } from "@/lib/cms-types";

afterEach(cleanup);

describe("public frame banner", () => {
  it("renders the shared banner image for the configured hero", () => {
    render(<PublicBanner image="/assets/hero-cleaner.jpg" />);

    const banner = screen.getByRole("img", { name: "Banner utama Pengadilan Negeri Tanah Grogot" });
    expect(banner).toBeInTheDocument();
  });

  it("renders an sr-only page title only when the caller owns the h1 (home)", () => {
    const { container, rerender } = render(
      <PublicBanner image="/assets/hero-cleaner.jpg" title="Pengadilan Negeri Tanah Grogot" />,
    );

    expect(container.querySelector("h1")).toHaveTextContent("Pengadilan Negeri Tanah Grogot");

    // Detail screens own their h1 (ScreenIntro); the shared banner must not
    // inject a second page-level heading there.
    rerender(<PublicBanner image="/assets/hero-cleaner.jpg" />);
    expect(container.querySelector("h1")).toBeNull();
  });
});

describe("public services grid", () => {
  const services: QuickLink[] = [
    { title: "PTSP Online", href: "/ptsp-online", image: "/assets/quick-survei.jpg" },
    { title: "Siakap", href: "https://sipp.pntanahgrogot.go.id", image: "/assets/quick-siakap.jpg" },
    { title: "e-Court", href: "https://ecourt.example.test", image: "/assets/quick-ecourt.jpg" },
  ];

  it("shows every configured service at once instead of one rotating slide", () => {
    const { container } = render(<ServiceGrid services={services} />);

    const grid = container.querySelector(".public-services__grid");
    expect(grid, "the service grid must exist").not.toBeNull();
    const tiles = grid?.querySelectorAll("a") ?? [];
    expect(tiles).toHaveLength(3);
    expect(screen.getByText("PTSP Online")).toBeInTheDocument();
    expect(screen.getByText("Siakap")).toBeInTheDocument();
    expect(screen.getByText("e-Court")).toBeInTheDocument();
  });

  it("keeps internal services as client links without a new-tab target", () => {
    render(<ServiceGrid services={services} />);

    const internal = screen.getByText("PTSP Online").closest("a");
    expect(internal).toHaveAttribute("href", "/ptsp-online");
    expect(internal).not.toHaveAttribute("target");
  });

  it("keeps external services as absolute links that open in a new tab safely", () => {
    render(<ServiceGrid services={services} />);

    const external = screen.getByText("e-Court").closest("a");
    expect(external).toHaveAttribute("href", "https://ecourt.example.test");
    expect(external).toHaveAttribute("target", "_blank");
    expect(external).toHaveAttribute("rel", expect.stringContaining("noopener"));
  });

  it("states honestly when no service is configured instead of inventing tiles", () => {
    render(<ServiceGrid services={[]} />);

    expect(screen.getByText(/belum ada layanan/i)).toBeInTheDocument();
    expect(document.querySelector(".public-services__grid a")).toBeNull();
  });

  it("renders duplicate CMS entries without React key collisions", () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      render(
        <ServiceGrid
          services={[
            { title: "PTSP Online", href: "/ptsp-online", image: "/a.jpg" },
            { title: "PTSP Online", href: "/ptsp-online", image: "/a.jpg" },
          ]}
        />,
      );

      const keyWarnings = errorSpy.mock.calls.filter((call) =>
        String(call[0]).includes("same key"),
      );
      expect(keyWarnings, "title+href keys must be disambiguated").toHaveLength(0);
    } finally {
      errorSpy.mockRestore();
    }
  });
});
