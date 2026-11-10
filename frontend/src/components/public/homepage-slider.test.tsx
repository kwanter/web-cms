import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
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

function stubMotionPreference(reduced: boolean) {
  const listeners = new Set<(event: MediaQueryListEvent) => void>();
  const queryList = {
    matches: reduced,
    addEventListener: (_type: string, listener: (event: MediaQueryListEvent) => void) => {
      listeners.add(listener);
    },
    removeEventListener: (_type: string, listener: (event: MediaQueryListEvent) => void) => {
      listeners.delete(listener);
    },
  };
  vi.stubGlobal(
    "matchMedia",
    vi.fn(() => queryList),
  );
  return {
    setReduced(next: boolean) {
      queryList.matches = next;
      for (const listener of listeners) {
        listener({ matches: next } as MediaQueryListEvent);
      }
    },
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
  it("renders labelled manual controls and starts autoplay when preferences allow it", () => {
    stubMotionPreference(false);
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

      // Packet 3C: autoplay with allowed motion preferences starts one timer
      // and exposes the explicit pause control immediately after mount.
      expect(intervalSpy).toHaveBeenCalledTimes(1);
      expect(screen.getByRole("button", { name: "Jeda putar otomatis" })).toBeInTheDocument();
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

describe("homepage slider (Packet 3C autoplay playback)", () => {
  function emptySection(): HomepageSliderSection {
    return { autoplay: true, intervalMs: 5000, items: [] };
  }

  function enabledSection(count: number, intervalMs = 5000): HomepageSliderSection {
    return {
      autoplay: true,
      intervalMs,
      items: Array.from({ length: count }, (_, index) =>
        slide(index + 1, `Judul slide ${index + 1}`),
      ),
    };
  }

  function stubDocumentVisibility(state: "visible" | "hidden") {
    Object.defineProperty(document, "visibilityState", { value: state, configurable: true });
    fireEvent(document, new Event("visibilitychange"));
  }

  function tick(ms: number) {
    act(() => {
      vi.advanceTimersByTime(ms);
    });
  }

  function flushSiteMotionObserver() {
    return act(async () => {});
  }

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    delete document.body.dataset.motion;
    Reflect.deleteProperty(document, "visibilityState");
  });

  it("advances after exactly the configured interval and restarts on interval change", () => {
    stubMotionPreference(false);
    vi.useFakeTimers();
    const { rerender } = render(<HomepageSlider section={enabledSection(2, 5000)} />);

    tick(4999);
    expect(screen.getByRole("heading", { level: 2, name: "Judul slide 1" })).toBeInTheDocument();
    tick(1);
    expect(screen.getByRole("heading", { level: 2, name: "Judul slide 2" })).toBeInTheDocument();

    // A new interval value restarts with the full configured duration.
    rerender(<HomepageSlider section={enabledSection(2, 8500)} />);
    tick(1);
    expect(screen.getByRole("heading", { level: 2, name: "Judul slide 2" })).toBeInTheDocument();
    tick(8498);
    expect(screen.getByRole("heading", { level: 2, name: "Judul slide 2" })).toBeInTheDocument();
    tick(1);
    expect(screen.getByRole("heading", { level: 2, name: "Judul slide 1" })).toBeInTheDocument();
  });

  it("never starts autoplay or pause controls when the section disables autoplay", () => {
    stubMotionPreference(false);
    vi.useFakeTimers();
    render(
      <HomepageSlider
        section={{ autoplay: false, intervalMs: 5000, items: [slide(1, "Judul slide 1"), slide(2, "Judul slide 2")] }}
      />,
    );

    tick(60_000);
    expect(screen.getByRole("heading", { level: 2, name: "Judul slide 1" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Jeda putar otomatis" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Lanjut putar otomatis" })).not.toBeInTheDocument();
    // Manual navigation stays available without autoplay.
    expect(screen.getByRole("button", { name: "Berikutnya" })).toBeInTheDocument();
  });

  it("never starts autoplay or any controls with a single usable item", () => {
    stubMotionPreference(false);
    vi.useFakeTimers();
    const { container } = render(<HomepageSlider section={enabledSection(1, 5000)} />);

    tick(60_000);
    expect(screen.getByRole("heading", { level: 2, name: "Judul slide 1" })).toBeInTheDocument();
    expect(container.querySelectorAll("button")).toHaveLength(0);
  });

  it("pauses while hovered and resumes with a full interval after the hover ends", () => {
    stubMotionPreference(false);
    vi.useFakeTimers();
    render(<HomepageSlider section={enabledSection(2, 5000)} />);

    const region = screen.getByRole("region", { name: "Informasi beranda" });
    fireEvent.mouseEnter(region);
    tick(20_000);
    expect(screen.getByRole("heading", { level: 2, name: "Judul slide 1" })).toBeInTheDocument();

    fireEvent.mouseLeave(region);
    tick(4999);
    expect(screen.getByRole("heading", { level: 2, name: "Judul slide 1" })).toBeInTheDocument();
    tick(1);
    expect(screen.getByRole("heading", { level: 2, name: "Judul slide 2" })).toBeInTheDocument();
  });

  it("resumes autoplay after the slides vanish under the pointer", () => {
    stubMotionPreference(false);
    vi.useFakeTimers();
    const { rerender } = render(<HomepageSlider section={enabledSection(3, 5000)} />);

    const region = screen.getByRole("region", { name: "Informasi beranda" });
    fireEvent.mouseEnter(region);

    // The slider unmounts its own markup while the pointer is still over it,
    // so no mouseleave is ever delivered. The blocker must not outlive the
    // slides, or autoplay stays off for the rest of the page's life.
    rerender(<HomepageSlider section={emptySection()} />);
    rerender(<HomepageSlider section={enabledSection(3, 5000)} />);

    tick(5000);
    expect(screen.getByRole("heading", { level: 2, name: "Judul slide 2" })).toBeInTheDocument();
  });

  it("pauses while focus is inside and never restarts from focus moving between controls", () => {
    stubMotionPreference(false);
    vi.useFakeTimers();
    render(<HomepageSlider section={enabledSection(2, 5000)} />);

    const previous = screen.getByRole("button", { name: "Sebelumnya" });
    const next = screen.getByRole("button", { name: "Berikutnya" });

    fireEvent.focus(previous);
    tick(20_000);
    expect(screen.getByRole("heading", { level: 2, name: "Judul slide 1" })).toBeInTheDocument();

    // Moving focus between internal controls keeps the slider paused: the
    // related target stays contained so no transient timer may fire.
    fireEvent.blur(previous, { relatedTarget: next });
    fireEvent.focus(next, { relatedTarget: previous });
    tick(20_000);
    expect(screen.getByRole("heading", { level: 2, name: "Judul slide 1" })).toBeInTheDocument();

    fireEvent.blur(next);
    tick(4999);
    expect(screen.getByRole("heading", { level: 2, name: "Judul slide 1" })).toBeInTheDocument();
    tick(1);
    expect(screen.getByRole("heading", { level: 2, name: "Judul slide 2" })).toBeInTheDocument();
  });

  it("pauses while the document is hidden and resumes when it becomes visible", () => {
    stubMotionPreference(false);
    vi.useFakeTimers();
    render(<HomepageSlider section={enabledSection(2, 5000)} />);

    stubDocumentVisibility("hidden");
    tick(20_000);
    expect(screen.getByRole("heading", { level: 2, name: "Judul slide 1" })).toBeInTheDocument();

    stubDocumentVisibility("visible");
    tick(4999);
    expect(screen.getByRole("heading", { level: 2, name: "Judul slide 1" })).toBeInTheDocument();
    tick(1);
    expect(screen.getByRole("heading", { level: 2, name: "Judul slide 2" })).toBeInTheDocument();
  });

  it("keeps explicit pause through hover, focus, and visibility cycles until Resume", () => {
    stubMotionPreference(false);
    vi.useFakeTimers();
    render(<HomepageSlider section={enabledSection(2, 5000)} />);

    fireEvent.click(screen.getByRole("button", { name: "Jeda putar otomatis" }));
    expect(
      screen.getByRole("button", { name: "Lanjut putar otomatis" }),
    ).toBeInTheDocument();

    const region = screen.getByRole("region", { name: "Informasi beranda" });
    const previous = screen.getByRole("button", { name: "Sebelumnya" });
    fireEvent.mouseEnter(region);
    fireEvent.mouseLeave(region);
    stubDocumentVisibility("hidden");
    stubDocumentVisibility("visible");
    fireEvent.focus(previous);
    fireEvent.blur(previous);
    tick(20_000);
    expect(screen.getByRole("heading", { level: 2, name: "Judul slide 1" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Lanjut putar otomatis" }));
    tick(4999);
    expect(screen.getByRole("heading", { level: 2, name: "Judul slide 1" })).toBeInTheDocument();
    tick(1);
    expect(screen.getByRole("heading", { level: 2, name: "Judul slide 2" })).toBeInTheDocument();
  });

  it("pauses autoplay from next, previous, and indicator navigation until Resume", () => {
    stubMotionPreference(false);
    vi.useFakeTimers();

    // Path 1: next.
    const nextRender = render(<HomepageSlider section={enabledSection(3, 5000)} />);
    fireEvent.click(screen.getByRole("button", { name: "Berikutnya" }));
    tick(20_000);
    expect(screen.getByRole("heading", { level: 2, name: "Judul slide 2" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Lanjut putar otomatis" }));
    tick(5000);
    expect(screen.getByRole("heading", { level: 2, name: "Judul slide 3" })).toBeInTheDocument();
    nextRender.unmount();

    // Path 2: previous.
    const previousRender = render(<HomepageSlider section={enabledSection(3, 5000)} />);
    fireEvent.click(screen.getByRole("button", { name: "Sebelumnya" }));
    tick(20_000);
    expect(screen.getByRole("heading", { level: 2, name: "Judul slide 3" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Lanjut putar otomatis" }));
    tick(5000);
    expect(screen.getByRole("heading", { level: 2, name: "Judul slide 1" })).toBeInTheDocument();
    previousRender.unmount();

    // Path 3: indicator.
    render(<HomepageSlider section={enabledSection(3, 5000)} />);
    fireEvent.click(screen.getByRole("button", { name: "Slide 2 dari 3" }));
    tick(20_000);
    expect(screen.getByRole("heading", { level: 2, name: "Judul slide 2" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Lanjut putar otomatis" }));
    tick(5000);
    expect(screen.getByRole("heading", { level: 2, name: "Judul slide 3" })).toBeInTheDocument();
  });

  it("starts the timer after Resume only once focus has left the slider", () => {
    stubMotionPreference(false);
    vi.useFakeTimers();
    render(<HomepageSlider section={enabledSection(3, 5000)} />);

    fireEvent.click(screen.getByRole("button", { name: "Berikutnya" }));
    const resume = screen.getByRole("button", { name: "Lanjut putar otomatis" });
    fireEvent.focus(resume);
    fireEvent.click(resume);
    tick(20_000);
    expect(screen.getByRole("heading", { level: 2, name: "Judul slide 2" })).toBeInTheDocument();

    fireEvent.blur(resume);
    tick(4999);
    expect(screen.getByRole("heading", { level: 2, name: "Judul slide 2" })).toBeInTheDocument();
    tick(1);
    expect(screen.getByRole("heading", { level: 2, name: "Judul slide 3" })).toBeInTheDocument();
  });

  it("disables autoplay for the system reduced-motion preference initially and live", () => {
    const motion = stubMotionPreference(true);
    vi.useFakeTimers();
    render(<HomepageSlider section={enabledSection(2, 5000)} />);

    tick(20_000);
    expect(screen.getByRole("heading", { level: 2, name: "Judul slide 1" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Jeda putar otomatis" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Berikutnya" })).toBeInTheDocument();

    act(() => {
      motion.setReduced(false);
    });
    tick(5000);
    expect(screen.getByRole("heading", { level: 2, name: "Judul slide 2" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Jeda putar otomatis" })).toBeInTheDocument();

    act(() => {
      motion.setReduced(true);
    });
    tick(20_000);
    expect(screen.getByRole("heading", { level: 2, name: "Judul slide 2" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Jeda putar otomatis" })).not.toBeInTheDocument();
  });

  it("respects the site data-motion preference initially and on live changes", async () => {
    document.body.dataset.motion = "reduce";
    stubMotionPreference(false);
    vi.useFakeTimers();
    render(<HomepageSlider section={enabledSection(2, 5000)} />);

    tick(20_000);
    expect(screen.getByRole("heading", { level: 2, name: "Judul slide 1" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Jeda putar otomatis" })).not.toBeInTheDocument();

    delete document.body.dataset.motion;
    await flushSiteMotionObserver();
    tick(5000);
    expect(screen.getByRole("heading", { level: 2, name: "Judul slide 2" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Jeda putar otomatis" })).toBeInTheDocument();

    document.body.dataset.motion = "reduce";
    await flushSiteMotionObserver();
    tick(20_000);
    expect(screen.getByRole("heading", { level: 2, name: "Judul slide 2" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Jeda putar otomatis" })).not.toBeInTheDocument();
  });

  it("clears the interval on unmount so no callback survives", () => {
    stubMotionPreference(false);
    vi.useFakeTimers();
    const clearIntervalSpy = vi.spyOn(window, "clearInterval");
    const { unmount } = render(<HomepageSlider section={enabledSection(2, 5000)} />);

    const callsBefore = clearIntervalSpy.mock.calls.length;
    unmount();
    expect(clearIntervalSpy.mock.calls.length).toBeGreaterThan(callsBefore);

    tick(20_000);
    expect(
      screen.queryByRole("region", { name: "Informasi beranda" }),
    ).not.toBeInTheDocument();
    clearIntervalSpy.mockRestore();
  });

  it("advances without moving focus while the indicator state follows", () => {
    stubMotionPreference(false);
    vi.useFakeTimers();
    render(<HomepageSlider section={enabledSection(3, 5000)} />);

    const next = screen.getByRole("button", { name: "Berikutnya" });
    next.focus();
    expect(document.activeElement).toBe(next);

    tick(5000);
    expect(screen.getByRole("heading", { level: 2, name: "Judul slide 2" })).toBeInTheDocument();
    expect(document.activeElement).toBe(next);
    expect(screen.getByRole("button", { name: "Slide 2 dari 3" })).toHaveAttribute(
      "aria-current",
      "true",
    );
    expect(screen.getByRole("button", { name: "Slide 1 dari 3" })).not.toHaveAttribute(
      "aria-current",
    );
  });

  it("never announces automatic rotations, including after manual navigation and Resume", () => {
    stubMotionPreference(false);
    vi.useFakeTimers();
    render(<HomepageSlider section={enabledSection(2, 5000)} />);

    tick(5000);
    expect(screen.getByRole("heading", { level: 2, name: "Judul slide 2" })).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("");

    // A prior manual change may announce, but later automatic rotations must
    // stay silent after the user resumes.
    fireEvent.click(screen.getByRole("button", { name: "Berikutnya" }));
    expect(screen.getByRole("status")).toHaveTextContent("Slide 1 dari 2: Judul slide 1");
    fireEvent.click(screen.getByRole("button", { name: "Lanjut putar otomatis" }));
    tick(5000);
    expect(screen.getByRole("heading", { level: 2, name: "Judul slide 2" })).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("");
  });

  it("restarts on item count changes and drops timers below two items", () => {
    stubMotionPreference(false);
    vi.useFakeTimers();
    const { rerender } = render(<HomepageSlider section={enabledSection(3, 5000)} />);

    tick(4999);
    expect(screen.getByRole("heading", { level: 2, name: "Judul slide 1" })).toBeInTheDocument();

    // Count change restarts the full interval.
    rerender(<HomepageSlider section={enabledSection(2, 5000)} />);
    tick(1);
    tick(4998);
    expect(screen.getByRole("heading", { level: 2, name: "Judul slide 1" })).toBeInTheDocument();
    tick(1);
    expect(screen.getByRole("heading", { level: 2, name: "Judul slide 2" })).toBeInTheDocument();

    // Shrinking to one item stops the timer and removes pause controls.
    rerender(<HomepageSlider section={enabledSection(1, 5000)} />);
    tick(20_000);
    expect(screen.getByRole("heading", { level: 2, name: "Judul slide 1" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Jeda putar otomatis" })).not.toBeInTheDocument();
  });

  it("keeps stable identity across reorders and never selects a removed slide", () => {
    stubMotionPreference(false);
    vi.useFakeTimers();
    const { rerender } = render(<HomepageSlider section={enabledSection(3, 5000)} />);

    tick(5000);
    expect(screen.getByRole("heading", { level: 2, name: "Judul slide 2" })).toBeInTheDocument();

    rerender(
      <HomepageSlider
        section={{
          autoplay: true,
          intervalMs: 5000,
          items: [slide(3, "Judul slide 3"), slide(1, "Judul slide 1"), slide(2, "Judul slide 2")],
        }}
      />,
    );
    expect(screen.getByRole("heading", { level: 2, name: "Judul slide 2" })).toBeInTheDocument();
    tick(5000);
    expect(screen.getByRole("heading", { level: 2, name: "Judul slide 3" })).toBeInTheDocument();

    // Removing the active slide falls back to the first item and later ticks
    // only select surviving identities.
    rerender(
      <HomepageSlider
        section={{
          autoplay: true,
          intervalMs: 5000,
          items: [slide(1, "Judul slide 1"), slide(2, "Judul slide 2")],
        }}
      />,
    );
    expect(screen.getByRole("heading", { level: 2, name: "Judul slide 1" })).toBeInTheDocument();
    tick(5000);
    expect(screen.getByRole("heading", { level: 2, name: "Judul slide 2" })).toBeInTheDocument();
    tick(5000);
    expect(screen.getByRole("heading", { level: 2, name: "Judul slide 1" })).toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { level: 2, name: "Judul slide 3" }),
    ).not.toBeInTheDocument();
  });
});

describe("homepage slider (Packet 4B image-error recovery)", () => {
  function sectionFromItems(items: HomepageSliderSection["items"], autoplay = false) {
    return { autoplay, intervalMs: 6000, items };
  }

  function failCurrentImage() {
    fireEvent.error(screen.getByRole("img"));
  }

  function displayedImageSrc() {
    return decodeURIComponent(screen.getByRole("img").getAttribute("src") ?? "");
  }

  function tick(ms: number) {
    act(() => {
      vi.advanceTimersByTime(ms);
    });
  }

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    delete document.body.dataset.motion;
    Reflect.deleteProperty(document, "visibilityState");
  });

  it("removes only the failed identity and keeps the other slide's image and CTA intact", () => {
    const { container } = render(
      <HomepageSlider
        section={sectionFromItems([
          slide(1, "Judul slide 1"),
          slide(2, "Judul slide 2", true),
        ])}
      />,
    );

    failCurrentImage();

    expect(screen.getByRole("heading", { level: 2, name: "Judul slide 2" })).toBeInTheDocument();
    expect(screen.getAllByRole("img")).toHaveLength(1);
    expect(screen.getByRole("img", { name: "Foto slide 2" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Buka slide 2" })).toHaveAttribute(
      "href",
      "/pengumuman/slide-2",
    );
    // One usable slide: every control disappears.
    expect(container.querySelectorAll("button")).toHaveLength(0);
  });

  it("hides the whole section after the last usable image fails", () => {
    const { container, rerender } = render(
      <HomepageSlider
        section={sectionFromItems([slide(1, "Judul slide 1"), slide(2, "Judul slide 2")])}
      />,
    );

    failCurrentImage();
    expect(screen.getByRole("heading", { level: 2, name: "Judul slide 2" })).toBeInTheDocument();

    failCurrentImage();
    expect(container.firstElementChild).toBeNull();
  });

  it("stops autoplay and drops all controls when errors reduce the count below two", () => {
    stubMotionPreference(false);
    vi.useFakeTimers();
    const { container } = render(
      <HomepageSlider
        section={sectionFromItems([slide(1, "Judul slide 1"), slide(2, "Judul slide 2")], true)}
      />,
    );
    expect(screen.getByRole("button", { name: "Jeda putar otomatis" })).toBeInTheDocument();

    failCurrentImage();

    tick(20_000);
    expect(screen.getByRole("heading", { level: 2, name: "Judul slide 2" })).toBeInTheDocument();
    expect(container.querySelectorAll("button")).toHaveLength(0);
    expect(screen.queryByRole("button", { name: "Jeda putar otomatis" })).not.toBeInTheDocument();
  });

  it("recovers when the same slide id returns with a replacement URL", () => {
    const { rerender } = render(
      <HomepageSlider
        section={sectionFromItems([slide(1, "Judul slide 1"), slide(2, "Judul slide 2")])}
      />,
    );

    failCurrentImage();
    expect(screen.queryByRole("button", { name: "Slide 1 dari 2" })).not.toBeInTheDocument();

    rerender(
      <HomepageSlider
        section={sectionFromItems([
          { ...slide(1, "Judul slide 1"), imageUrl: "/storage/slides/slide-1-perbaikan.jpg" },
          slide(2, "Judul slide 2"),
        ])}
      />,
    );

    expect(screen.getByRole("button", { name: "Slide 1 dari 2" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Slide 1 dari 2" }));
    expect(screen.getByRole("heading", { level: 2, name: "Judul slide 1" })).toBeInTheDocument();
    expect(displayedImageSrc()).toContain("slide-1-perbaikan.jpg");
  });

  it("never blacklists a replaced URL when the stale element reports a late error", () => {
    const { rerender } = render(
      <HomepageSlider
        section={sectionFromItems([slide(1, "Judul slide 1"), slide(2, "Judul slide 2")])}
      />,
    );
    const staleImage = screen.getByRole("img");

    rerender(
      <HomepageSlider
        section={sectionFromItems([
          { ...slide(1, "Judul slide 1"), imageUrl: "/storage/slides/slide-1-perbaikan.jpg" },
          slide(2, "Judul slide 2"),
        ])}
      />,
    );

    // Identity-keyed media remounts on a URL change, so the stale element of
    // the old URL cannot poison the replacement.
    const current = screen.getByRole("img");
    expect(current).not.toBe(staleImage);

    fireEvent.error(staleImage);
    expect(screen.getByRole("heading", { level: 2, name: "Judul slide 1" })).toBeInTheDocument();
    expect(displayedImageSrc()).toContain("slide-1-perbaikan.jpg");

    // The current element failing under its own identity is still honored.
    failCurrentImage();
    expect(screen.getByRole("heading", { level: 2, name: "Judul slide 2" })).toBeInTheDocument();
  });

  it("removes each slide in turn through manual navigation until none remain", () => {
    const { container } = render(
      <HomepageSlider
        section={sectionFromItems([
          slide(1, "Judul slide 1"),
          slide(2, "Judul slide 2"),
          slide(3, "Judul slide 3"),
        ])}
      />,
    );

    failCurrentImage();
    expect(screen.getByRole("heading", { level: 2, name: "Judul slide 2" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Berikutnya" }));
    expect(screen.getByRole("heading", { level: 2, name: "Judul slide 3" })).toBeInTheDocument();
    failCurrentImage();
    expect(screen.getByRole("heading", { level: 2, name: "Judul slide 2" })).toBeInTheDocument();
    expect(container.querySelectorAll("button")).toHaveLength(0);

    failCurrentImage();
    expect(container.firstElementChild).toBeNull();
  });

  it("does not resurrect a slide the reader moved away from", () => {
    const { rerender } = render(
      <HomepageSlider
        section={sectionFromItems([
          slide(1, "Judul slide 1"),
          slide(2, "Judul slide 2"),
          slide(3, "Judul slide 3"),
        ])}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Slide 2 dari 3" }));
    expect(screen.getByRole("heading", { level: 2, name: "Judul slide 2" })).toBeInTheDocument();

    // Slide 2 leaves the collection: the view falls back, and the memory must
    // move with it instead of waiting to bring slide 2 back.
    rerender(
      <HomepageSlider
        section={sectionFromItems([slide(1, "Judul slide 1"), slide(3, "Judul slide 3")])}
      />,
    );
    expect(screen.getByRole("heading", { level: 2, name: "Judul slide 1" })).toBeInTheDocument();

    rerender(
      <HomepageSlider
        section={sectionFromItems([
          slide(1, "Judul slide 1"),
          slide(2, "Judul slide 2"),
          slide(3, "Judul slide 3"),
        ])}
      />,
    );
    expect(screen.getByRole("heading", { level: 2, name: "Judul slide 1" })).toBeInTheDocument();
  });

  it("keeps a failed identity excluded across prop reorders and removals", () => {
    const { rerender } = render(
      <HomepageSlider
        section={sectionFromItems([
          slide(1, "Judul slide 1"),
          slide(2, "Judul slide 2"),
          slide(3, "Judul slide 3"),
        ])}
      />,
    );

    failCurrentImage();
    expect(screen.getByRole("heading", { level: 2, name: "Judul slide 2" })).toBeInTheDocument();

    rerender(
      <HomepageSlider
        section={sectionFromItems([
          slide(3, "Judul slide 3"),
          slide(2, "Judul slide 2"),
          slide(1, "Judul slide 1"),
        ])}
      />,
    );
    expect(screen.getByRole("button", { name: "Slide 1 dari 2" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Slide 2 dari 2" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /dari 3/ })).not.toBeInTheDocument();
    // The reader stays on the slide they are actually looking at. The
    // remembered identity moved off the failed slide when it failed, so a
    // reorder cannot yank the view to a different slide.
    expect(screen.getByRole("heading", { level: 2, name: "Judul slide 2" })).toBeInTheDocument();

    rerender(
      <HomepageSlider
        section={sectionFromItems([slide(3, "Judul slide 3"), slide(1, "Judul slide 1")])}
      />,
    );
    expect(screen.getByRole("heading", { level: 2, name: "Judul slide 3" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Berikutnya/ })).not.toBeInTheDocument();
  });
});
