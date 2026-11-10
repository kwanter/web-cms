import { beforeEach, describe, expect, it, vi } from "vitest";

const { getGalleryMock, redirectMock } = vi.hoisted(() => ({
  getGalleryMock: vi.fn(),
  redirectMock: vi.fn(),
}));

vi.mock("@/lib/cms-client", () => ({
  getGallery: getGalleryMock,
}));

vi.mock("@/lib/cms-mappers", () => ({
  mapGalleryScreenData: (items: unknown[], meta: unknown) => ({ items, meta }),
}));

vi.mock("@/components/public-pages", () => ({
  GalleryScreen: () => null,
}));

// `redirect` throws in a real render; capture the target instead.
vi.mock("next/navigation", () => ({
  redirect: (href: string) => {
    redirectMock(href);
    throw new Error(`NEXT_REDIRECT:${href}`);
  },
}));

import GalleryPage from "./page";

const EMPTY = { data: [], current_page: 1, last_page: 1, total: 0 };

describe("GalleryPage filtering", () => {
  beforeEach(() => {
    redirectMock.mockReset();
    getGalleryMock.mockReset();
  });

  it("asks the API for the requested tab instead of filtering a page slice", async () => {
    getGalleryMock.mockResolvedValue({ ...EMPTY, current_page: 1, last_page: 3, total: 25 });

    await GalleryPage({ searchParams: Promise.resolve({ type: "video" }) });

    expect(getGalleryMock).toHaveBeenCalledWith(1, "video");
  });

  it("treats an unknown tab as the whole collection", async () => {
    getGalleryMock.mockResolvedValue(EMPTY);

    await GalleryPage({ searchParams: Promise.resolve({ type: "audio" }) });

    expect(getGalleryMock).toHaveBeenCalledWith(1, "all");
  });

  it("keeps the tab when redirecting a past-the-end page", async () => {
    getGalleryMock.mockResolvedValue({ ...EMPTY, current_page: 9, last_page: 2, total: 25 });

    await expect(
      GalleryPage({ searchParams: Promise.resolve({ page: "9", type: "photo" }) }),
    ).rejects.toThrow("NEXT_REDIRECT:/galeri?type=photo&page=2");

    expect(redirectMock).toHaveBeenCalledWith("/galeri?type=photo&page=2");
  });

  it("leaves the URL clean when the whole collection is requested", async () => {
    getGalleryMock.mockResolvedValue({ ...EMPTY, current_page: 9, last_page: 2, total: 25 });

    await expect(
      GalleryPage({ searchParams: Promise.resolve({ page: "9", type: "all" }) }),
    ).rejects.toThrow("NEXT_REDIRECT:/galeri?page=2");
  });
});
