import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { InnovationBannerSlider } from "./innovation-banner-slider";

import type { QuickLink } from "@/lib/cms-types";

const items: QuickLink[] = [
  { title: "Alice", href: "/alice", image: "/alice.jpg" },
  { title: "Posbakum", href: "/posbakum", image: "/posbakum.jpg" },
];

const ROTATION_MS = 4800;

function stubMotionPreference(reduced: boolean) {
  const queryList = {
    matches: reduced,
    addEventListener: () => {},
    removeEventListener: () => {},
  };
  vi.stubGlobal("matchMedia", vi.fn(() => queryList));
}

function tick(ms: number) {
  act(() => {
    vi.advanceTimersByTime(ms);
  });
}

describe("InnovationBannerSlider", () => {
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("hides the internal innovation badge without removing banner content", () => {
    render(<InnovationBannerSlider items={[{
      ...items[0],
      badge: "Inovasi Internal",
      description: "Informasi layanan ALICE",
    }]} />);

    expect(screen.queryByText("Inovasi Internal")).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Alice" })).toBeInTheDocument();
    expect(screen.getByText("Informasi layanan ALICE")).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "Alice" })).toBeInTheDocument();
    expect(screen.getByRole("link")).toHaveAttribute("href", "/alice");
  });

  it("keeps other category badges visible", () => {
    render(<InnovationBannerSlider items={[{ ...items[0], badge: "Layanan" }]} />);

    expect(screen.getByText("Layanan")).toBeInTheDocument();
  });

  it("hides previous and next buttons when there is only one item", () => {
    render(<InnovationBannerSlider items={[items[0]]} />);

    expect(screen.queryByRole("button", { name: "Banner sebelumnya" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Banner berikutnya" })).not.toBeInTheDocument();
  });

  it("shows previous and next buttons when there are multiple items", () => {
    render(<InnovationBannerSlider items={items} />);

    expect(screen.getByRole("button", { name: "Banner sebelumnya" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Banner berikutnya" })).toBeInTheDocument();
  });

  it("rotates on its interval when motion and visibility allow it", () => {
    stubMotionPreference(false);
    vi.useFakeTimers();
    render(<InnovationBannerSlider items={items} />);

    expect(screen.getByRole("heading", { name: "Alice" })).toBeInTheDocument();
    tick(ROTATION_MS - 1);
    expect(screen.getByRole("heading", { name: "Alice" })).toBeInTheDocument();
    tick(1);
    expect(screen.getByRole("heading", { name: "Posbakum" })).toBeInTheDocument();
  });

  it("never starts rotating under prefers-reduced-motion", () => {
    stubMotionPreference(true);
    vi.useFakeTimers();
    render(<InnovationBannerSlider items={items} />);

    tick(ROTATION_MS * 5);

    expect(screen.getByRole("heading", { name: "Alice" })).toBeInTheDocument();
    // No timer runs, so the pause control would be a lie and is not offered.
    expect(screen.queryByRole("button", { name: "Jeda putar otomatis" })).toBeNull();
  });

  it("stops while hovered and resumes after the pointer leaves", () => {
    stubMotionPreference(false);
    vi.useFakeTimers();
    // Three items: four ticks would land on index 1, so a running timer cannot
    // be mistaken for the starting slide.
    const three: QuickLink[] = [...items, { title: "e-Court", href: "/ecourt", image: "/ecourt.jpg" }];
    const { container } = render(<InnovationBannerSlider items={three} />);
    const region = container.querySelector(".innovation-slider")!;

    fireEvent.mouseEnter(region);
    tick(ROTATION_MS * 4);
    expect(screen.getByRole("heading", { name: "Alice" })).toBeInTheDocument();

    fireEvent.mouseLeave(region);
    tick(ROTATION_MS);
    expect(screen.getByRole("heading", { name: "Posbakum" })).toBeInTheDocument();
  });

  it("pauses on manual navigation and resumes only when asked", () => {
    stubMotionPreference(false);
    vi.useFakeTimers();
    render(<InnovationBannerSlider items={items} />);

    fireEvent.click(screen.getByRole("button", { name: "Banner berikutnya" }));
    expect(screen.getByRole("heading", { name: "Posbakum" })).toBeInTheDocument();

    // The operator chose a banner: autoplay stays out of the way.
    tick(ROTATION_MS * 3);
    expect(screen.getByRole("heading", { name: "Posbakum" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Lanjut putar otomatis" }));
    tick(ROTATION_MS);
    expect(screen.getByRole("heading", { name: "Alice" })).toBeInTheDocument();
  });
});
