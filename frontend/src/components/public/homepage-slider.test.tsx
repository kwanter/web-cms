import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { HomepageSlider } from "@/components/public/homepage-slider";

import type { HomepageSliderSection } from "@/lib/cms-types";

afterEach(cleanup);

const section: HomepageSliderSection = {
  autoplay: false,
  intervalMs: 6000,
  items: [
    {
      id: 1,
      imageUrl: "/storage/slides/panggilan.jpg",
      imageAlt: "Foto gedung sidang Pengadilan Negeri Tanah Grogot",
      title: 'Pemanggilan <b>Para Pihak</b> & "Sidang" Perdana',
      description: "Dengan ini <script>alert(1)</script> diberitahukan kepada umum.",
      buttonLabel: "Baca selengkapnya",
      buttonUrl: "/pengumuman/panggilan-perdana",
    },
  ],
};

describe("homepage slider (Packet 1E static first slide)", () => {
  it("renders no section when the slider data is absent, null, or empty", () => {
    const missing = render(<HomepageSlider />);
    expect(missing.container.firstElementChild).toBeNull();
    cleanup();

    const explicitlyNull = render(<HomepageSlider section={null} />);
    expect(explicitlyNull.container.firstElementChild).toBeNull();
    cleanup();

    const empty = render(
      <HomepageSlider section={{ autoplay: false, intervalMs: 6000, items: [] }} />,
    );
    expect(empty.container.firstElementChild).toBeNull();
  });

  it("renders the first slide statically with escaped text, exact alt, and no markup injection", () => {
    const { container } = render(<HomepageSlider section={section} />);

    // Escaped text: every literal character survives JSX default escaping.
    expect(
      screen.getByText('Pemanggilan <b>Para Pihak</b> & "Sidang" Perdana'),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Dengan ini <script>alert(1)</script> diberitahukan kepada umum."),
    ).toBeInTheDocument();
    expect(container.querySelector("b, script")).toBeNull();

    // Alt text is preserved exactly on the slide image.
    expect(screen.getByRole("img")).toHaveAttribute(
      "alt",
      "Foto gedung sidang Pengadilan Negeri Tanah Grogot",
    );
    expect(screen.getByRole("img")).toHaveAttribute("loading", "lazy");

    // The slide title is an h2; the page h1 stays owned by the banner.
    const heading = screen.getByRole("heading", { level: 2 });
    expect(heading).toHaveTextContent('Pemanggilan <b>Para Pihak</b> & "Sidang" Perdana');
  });

  it("renders the optional CTA as a same-tab link only when both fields exist", () => {
    render(<HomepageSlider section={section} />);

    const cta = screen.getByRole("link", { name: "Baca selengkapnya" });
    expect(cta).toHaveAttribute("href", "/pengumuman/panggilan-perdana");
    expect(cta).not.toHaveAttribute("target");
  });

  it("preserves maximum-length content and an unbroken CTA label", () => {
    const title = "T".repeat(180);
    const description = "D".repeat(1000);
    const buttonLabel = "L".repeat(80);
    render(<HomepageSlider section={{
      autoplay: false,
      intervalMs: 6000,
      items: [{ ...section.items[0]!, title, description, buttonLabel }],
    }} />);

    expect(screen.getByRole("heading", { level: 2 })).toHaveTextContent(title);
    expect(screen.getByText(description)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: buttonLabel })).toHaveAttribute(
      "href", "/pengumuman/panggilan-perdana",
    );
  });

  it("renders no CTA when the label and URL pair is incomplete", () => {
    const labelOnly = render(
      <HomepageSlider
        section={{
          autoplay: false,
          intervalMs: 6000,
          items: [{ ...section.items[0]!, buttonLabel: "Lihat", buttonUrl: null }],
        }}
      />,
    );
    expect(labelOnly.container.querySelector("a")).toBeNull();
    cleanup();

    const urlOnly = render(
      <HomepageSlider
        section={{
          autoplay: false,
          intervalMs: 6000,
          items: [{ ...section.items[0]!, buttonLabel: null, buttonUrl: "/pengumuman/x" }],
        }}
      />,
    );
    expect(urlOnly.container.querySelector("a")).toBeNull();
  });

  it("keeps the static render under multiple items and autoplay: no extra slides, controls, or timers", () => {
    const intervalSpy = vi.spyOn(window, "setInterval");
    try {
      const { container } = render(
        <HomepageSlider
          section={{
            autoplay: true,
            intervalMs: 6000,
            items: [
              section.items[0]!,
              {
                id: 2,
                imageUrl: "/storage/slides/kedua.jpg",
                imageAlt: "Foto kedua",
                title: "Slide kedua tidak dirender statis",
                description: "Kontrol navigasi adalah paket berikutnya.",
                buttonLabel: null,
                buttonUrl: null,
              },
            ],
          }}
        />,
      );

      // Only the first item is on the page.
      expect(screen.getAllByRole("img")).toHaveLength(1);
      expect(screen.queryByText("Slide kedua tidak dirender statis")).not.toBeInTheDocument();

      // Packet 1E owns no carousel chrome and starts no timer.
      expect(container.querySelectorAll("button")).toHaveLength(0);
      expect(intervalSpy).not.toHaveBeenCalled();
    } finally {
      intervalSpy.mockRestore();
    }
  });
});
