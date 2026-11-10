import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { MaklumatLightbox } from "@/components/maklumat-lightbox";

import type { MaklumatAsset } from "@/lib/cms-types";

function asset(overrides: Partial<MaklumatAsset> = {}): MaklumatAsset {
  return {
    id: "publik",
    title: "Maklumat Pelayanan",
    badge: "Dokumen",
    description: "Komitmen layanan.",
    image: "/assets/maklumat-publik.jpg",
    href: null,
    isConfigured: true,
    ...overrides,
  };
}

describe("MaklumatLightbox", () => {
  afterEach(cleanup);

  it("opens the document the reader clicked", () => {
    render(<MaklumatLightbox assets={[asset()]} />);

    fireEvent.click(screen.getByRole("button", { name: "Perbesar" }));

    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(screen.getByRole("dialog").textContent).toContain("Maklumat Pelayanan");
  });

  it("shows the refreshed document instead of the one it was opened with", () => {
    const { rerender } = render(<MaklumatLightbox assets={[asset()]} />);
    fireEvent.click(screen.getByRole("button", { name: "Perbesar" }));

    rerender(
      <MaklumatLightbox
        assets={[
          asset({
            title: "Maklumat Pelayanan 2026",
            image: "/assets/maklumat-publik-2026.jpg",
          }),
        ]}
      />,
    );

    const dialog = screen.getByRole("dialog");
    expect(dialog.textContent).toContain("Maklumat Pelayanan 2026");
    expect(dialog.textContent).not.toContain("Maklumat PelayananKomitmen");
  });

  it("closes when the document is no longer in the payload", () => {
    const { rerender } = render(<MaklumatLightbox assets={[asset()]} />);
    fireEvent.click(screen.getByRole("button", { name: "Perbesar" }));

    rerender(<MaklumatLightbox assets={[asset({ id: "informasi", title: "Maklumat Informasi" })]} />);

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("closes on Escape", () => {
    render(<MaklumatLightbox assets={[asset()]} />);
    fireEvent.click(screen.getByRole("button", { name: "Perbesar" }));

    fireEvent.keyDown(document, { key: "Escape" });

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});
