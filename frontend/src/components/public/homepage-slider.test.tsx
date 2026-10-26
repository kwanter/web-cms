import { cleanup, fireEvent, render, screen } from "@testing-library/react";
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

function slide(id: number, title: string, withCta = false): HomepageSliderSection["items"][number] {
  return {
    id,
    imageUrl: `/storage/slides/slide-${id}.jpg`,
    imageAlt: `Foto slide ${id}`,
    title,
    description: `Deskripsi slide ${id}.`,
    buttonLabel: withCta ? `Buka slide ${id}` : null,
    buttonUrl: withCta ? `/pengumuman/slide-${id}` : null,
  };
}

function multiSection(count: number, autoplay = false): HomepageSliderSection {
  return {
    autoplay,
    intervalMs: 6000,
    items: Array.from({ length: count }, (_, index) =>
      slide(index + 1, `Judul slide ${index + 1}`),
    ),
  };
}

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
});

describe("homepage slider (Packet 2C manual navigation)", () => {
  it("renders labelled manual controls for multiple items without starting any timer", () => {
    const intervalSpy = vi.spyOn(window, "setInterval");
    try {
      const { container } = render(<HomepageSlider section={multiSection(2, true)} />);

      expect(screen.getByRole("button", { name: "Sebelumnya" })).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Berikutnya" })).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Slide 1 dari 2" })).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Slide 2 dari 2" })).toBeInTheDocument();

      for (const button of container.querySelectorAll("button")) {
        expect(button).toHaveAttribute("type", "button");
      }

      // Only the active item is on the page.
      expect(screen.getAllByRole("img")).toHaveLength(1);
      expect(screen.queryByText("Judul slide 2")).not.toBeInTheDocument();

      // Autoplay belongs to Slice 3: no timer starts even when enabled.
      expect(intervalSpy).not.toHaveBeenCalled();
    } finally {
      intervalSpy.mockRestore();
    }
  });

  it("advances with next and wraps from the last slide back to the first", () => {
    render(<HomepageSlider section={multiSection(3)} />);

    fireEvent.click(screen.getByRole("button", { name: "Berikutnya" }));
    expect(screen.getByRole("heading", { level: 2, name: "Judul slide 2" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Berikutnya" }));
    expect(screen.getByRole("heading", { level: 2, name: "Judul slide 3" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Berikutnya" }));
    expect(screen.getByRole("heading", { level: 2, name: "Judul slide 1" })).toBeInTheDocument();
  });

  it("steps back with previous and wraps from the first slide to the last", () => {
    render(<HomepageSlider section={multiSection(3)} />);

    fireEvent.click(screen.getByRole("button", { name: "Sebelumnya" }));
    expect(screen.getByRole("heading", { level: 2, name: "Judul slide 3" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Sebelumnya" }));
    expect(screen.getByRole("heading", { level: 2, name: "Judul slide 2" })).toBeInTheDocument();
  });

  it("lets each indicator select its slide and marks only the current one", () => {
    render(<HomepageSlider section={multiSection(3)} />);

    const third = screen.getByRole("button", { name: "Slide 3 dari 3" });
    expect(third).not.toHaveAttribute("aria-current");
    fireEvent.click(third);

    expect(screen.getByRole("heading", { level: 2, name: "Judul slide 3" })).toBeInTheDocument();
    expect(third).toHaveAttribute("aria-current", "true");
    expect(screen.getByRole("button", { name: "Slide 1 dari 3" })).not.toHaveAttribute(
      "aria-current",
    );
    expect(screen.getByRole("button", { name: "Slide 2 dari 3" })).not.toHaveAttribute(
      "aria-current",
    );
  });

  it("announces the current slide politely only after a manual change", () => {
    const { rerender } = render(<HomepageSlider section={multiSection(2)} />);

    const status = screen.getByRole("status");
    expect(status).toHaveTextContent("");

    fireEvent.click(screen.getByRole("button", { name: "Berikutnya" }));
    expect(status).toHaveTextContent("Slide 2 dari 2: Judul slide 2");

    // A props refetch with identical content must not change the announcement.
    rerender(<HomepageSlider section={multiSection(2)} />);
    expect(screen.getByRole("status")).toHaveTextContent("Slide 2 dari 2: Judul slide 2");

    // Moving focus between controls announces nothing new.
    fireEvent.focus(screen.getByRole("button", { name: "Sebelumnya" }));
    expect(screen.getByRole("status")).toHaveTextContent("Slide 2 dari 2: Judul slide 2");
  });

  it("keeps inactive slides out of the DOM so their links can never take focus", () => {
    render(
      <HomepageSlider
        section={{
          autoplay: false,
          intervalMs: 6000,
          items: [slide(1, "Judul slide 1", true), slide(2, "Judul slide 2", true)],
        }}
      />,
    );

    expect(screen.getAllByRole("link")).toHaveLength(1);
    expect(screen.getByRole("link", { name: "Buka slide 1" })).toHaveAttribute(
      "href",
      "/pengumuman/slide-1",
    );

    fireEvent.click(screen.getByRole("button", { name: "Berikutnya" }));

    expect(screen.getAllByRole("link")).toHaveLength(1);
    expect(screen.getByRole("link", { name: "Buka slide 2" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Buka slide 1" })).not.toBeInTheDocument();
  });

  it("preserves the active identity when props reorder", () => {
    const { rerender } = render(<HomepageSlider section={multiSection(3)} />);

    fireEvent.click(screen.getByRole("button", { name: "Berikutnya" }));
    expect(screen.getByRole("heading", { level: 2, name: "Judul slide 2" })).toBeInTheDocument();

    rerender(
      <HomepageSlider
        section={{
          autoplay: false,
          intervalMs: 6000,
          items: [slide(3, "Judul slide 3"), slide(1, "Judul slide 1"), slide(2, "Judul slide 2")],
        }}
      />,
    );

    expect(screen.getByRole("heading", { level: 2, name: "Judul slide 2" })).toBeInTheDocument();
  });

  it("falls back to the first slide when the active slide is removed", () => {
    const { rerender } = render(<HomepageSlider section={multiSection(3)} />);

    fireEvent.click(screen.getByRole("button", { name: "Berikutnya" }));
    expect(screen.getByRole("heading", { level: 2, name: "Judul slide 2" })).toBeInTheDocument();

    rerender(
      <HomepageSlider
        section={{
          autoplay: false,
          intervalMs: 6000,
          items: [slide(1, "Judul slide 1"), slide(3, "Judul slide 3")],
        }}
      />,
    );

    expect(screen.getByRole("heading", { level: 2, name: "Judul slide 1" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Slide 1 dari 2" })).toHaveAttribute(
      "aria-current",
      "true",
    );
  });

  it("does not resurrect a stale active slide after the collection empties and returns", () => {
    const { rerender } = render(<HomepageSlider section={multiSection(2)} />);

    fireEvent.click(screen.getByRole("button", { name: "Berikutnya" }));
    expect(screen.getByRole("heading", { level: 2, name: "Judul slide 2" })).toBeInTheDocument();

    rerender(<HomepageSlider section={{ autoplay: false, intervalMs: 6000, items: [] }} />);
    expect(document.querySelector("section")).toBeNull();

    rerender(<HomepageSlider section={multiSection(2)} />);

    expect(screen.getByRole("heading", { level: 2, name: "Judul slide 1" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Slide 1 dari 2" })).toHaveAttribute(
      "aria-current",
      "true",
    );
  });

  it("removes redundant controls when the collection shrinks to one slide", () => {
    const { rerender, container } = render(<HomepageSlider section={multiSection(2)} />);
    expect(screen.getByRole("button", { name: "Berikutnya" })).toBeInTheDocument();

    rerender(
      <HomepageSlider
        section={{
          autoplay: false,
          intervalMs: 6000,
          items: [slide(2, "Judul slide 2")],
        }}
      />,
    );

    expect(container.querySelectorAll("button")).toHaveLength(0);
    expect(screen.getByRole("heading", { level: 2, name: "Judul slide 2" })).toBeInTheDocument();
    expect(screen.getAllByRole("img")).toHaveLength(1);
  });

  it("moves between single and multiple collections without stale controls", () => {
    const single: HomepageSliderSection = {
      autoplay: false,
      intervalMs: 6000,
      items: [slide(1, "Judul slide 1")],
    };
    const { rerender, container } = render(<HomepageSlider section={single} />);
    expect(container.querySelectorAll("button")).toHaveLength(0);

    rerender(<HomepageSlider section={multiSection(3)} />);
    expect(container.querySelectorAll("button")).toHaveLength(5);

    rerender(<HomepageSlider section={single} />);
    expect(container.querySelectorAll("button")).toHaveLength(0);
    expect(screen.getByRole("heading", { level: 2, name: "Judul slide 1" })).toBeInTheDocument();
  });

  it("keeps over-contract text fully present in the DOM", () => {
    const title = "U".repeat(250);
    const description = "P".repeat(2000);
    const { container } = render(
      <HomepageSlider
        section={{
          autoplay: false,
          intervalMs: 6000,
          items: [{ ...slide(1, title), description }],
        }}
      />,
    );

    expect(container.textContent).toContain(title);
    expect(container.textContent).toContain(description);
    expect(screen.getByRole("heading", { level: 2 }).textContent).toHaveLength(250);
  });

  it("renders ten indicators and keeps the current one trackable", () => {
    render(<HomepageSlider section={multiSection(10)} />);

    const indicators = screen.getAllByRole("button", { name: /^Slide \d+ dari 10$/ });
    expect(indicators).toHaveLength(10);
    expect(indicators[0]).toHaveAttribute("aria-current", "true");

    fireEvent.click(screen.getByRole("button", { name: "Slide 10 dari 10" }));
    expect(screen.getByRole("heading", { level: 2, name: "Judul slide 10" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Slide 10 dari 10" })).toHaveAttribute(
      "aria-current",
      "true",
    );
    expect(screen.getByRole("button", { name: "Slide 1 dari 10" })).not.toHaveAttribute(
      "aria-current",
    );
  });
});
