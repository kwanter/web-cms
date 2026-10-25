import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { mapChromeViewModel } from "@/lib/cms-mappers";

import { UtilityBar } from "./utility-bar";

function settings(logos: Record<string, unknown> = {}) {
  return mapChromeViewModel(
    { settings: { social_links: { Instagram: "https://instagram.com/" }, ...logos }, visitor_stats: { total: 0, today: 0, week: 0, month: 0, year: 0 } },
    { header: [], footer: [] },
  ).settings;
}

afterEach(cleanup);

describe("optional integrity logos beside social links", () => {
  it("does not render logos or their slots without supplied assets", () => {
    const { container } = render(<UtilityBar settings={settings()} />);
    expect(screen.queryByRole("img")).not.toBeInTheDocument();
    expect(container.querySelector(".utility-bar__integrity-logo")).toBeNull();
    expect(screen.getByRole("link", { name: "Instagram" })).toBeInTheDocument();
  });

  it.each(["wbk_logo", "wbbm_logo"])("shows only the provided %s beside social links", (key) => {
    const { container } = render(<UtilityBar settings={settings({ [key]: "/assets/supplied-logo.png" })} />);
    const image = screen.getByRole("img", { name: key === "wbk_logo" ? "Logo WBK" : "Logo WBBM" });
    expect(image.closest(".utility-bar__social")).not.toBeNull();
    expect(container.querySelectorAll(".utility-bar__integrity-logo")).toHaveLength(1);
  });

  it("renders both supplied logos independently", () => {
    render(<UtilityBar settings={settings({ wbk_logo: "/assets/wbk.png", wbbm_logo: "/assets/wbbm.png" })} />);
    expect(screen.getByRole("img", { name: "Logo WBK" })).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "Logo WBBM" })).toBeInTheDocument();
  });

  it("removes a failed image and recovers when its source is replaced", () => {
    const { rerender } = render(<UtilityBar settings={settings({ wbk_logo: "/assets/broken.png", wbbm_logo: "/assets/wbbm.png" })} />);
    fireEvent.error(screen.getByRole("img", { name: "Logo WBK" }));
    expect(screen.queryByRole("img", { name: "Logo WBK" })).not.toBeInTheDocument();
    expect(screen.getByRole("img", { name: "Logo WBBM" })).toBeInTheDocument();
    rerender(<UtilityBar settings={settings({ wbk_logo: "/assets/replacement.png" })} />);
    expect(screen.getByRole("img", { name: "Logo WBK" })).toHaveAttribute("src", "/assets/replacement.png");
  });

  it("ignores unsafe and blank logo sources", () => {
    render(<UtilityBar settings={settings({ wbk_logo: "javascript:alert(1)", wbbm_logo: "  " })} />);
    expect(screen.queryByRole("img")).not.toBeInTheDocument();
  });
});
