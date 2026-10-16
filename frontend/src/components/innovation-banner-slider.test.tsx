import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { InnovationBannerSlider } from "./innovation-banner-slider";

import type { QuickLink } from "@/lib/cms-types";

const items: QuickLink[] = [
  { title: "Alice", href: "/alice", image: "/alice.jpg" },
  { title: "Posbakum", href: "/posbakum", image: "/posbakum.jpg" },
];

describe("InnovationBannerSlider", () => {
  afterEach(cleanup);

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
});
