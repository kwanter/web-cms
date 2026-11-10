import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { GalleryScreen } from "@/components/public/gallery-screen";

import type { GalleryScreenData } from "@/lib/cms-types";

function data(overrides: Partial<GalleryScreenData> = {}): GalleryScreenData {
  return {
    breadcrumb: "Galeri",
    title: "Galeri",
    items: [{ title: "Foto", image: "/foto.jpg", mediaType: "image" }],
    current_page: 1,
    last_page: 3,
    activeType: "all",
    counts: { all: 25, photo: 20, video: 5 },
    ...overrides,
  };
}

describe("GalleryScreen pagination", () => {
  afterEach(cleanup);

  it("keeps the active tab when paging forward", () => {
    render(<GalleryScreen data={data({ activeType: "photo" })} />);

    expect(screen.getByRole("link", { name: /Berikutnya/ }).getAttribute("href")).toBe(
      "/galeri?type=photo&page=2",
    );
  });

  it("keeps the active tab when paging back", () => {
    render(<GalleryScreen data={data({ activeType: "video", current_page: 2 })} />);

    expect(screen.getByRole("link", { name: /Sebelumnya/ }).getAttribute("href")).toBe(
      "/galeri?type=video",
    );
  });

  it("leaves the URL clean for the whole collection", () => {
    render(<GalleryScreen data={data({ current_page: 2 })} />);

    expect(screen.getByRole("link", { name: /Berikutnya/ }).getAttribute("href")).toBe(
      "/galeri?page=3",
    );
  });
});
