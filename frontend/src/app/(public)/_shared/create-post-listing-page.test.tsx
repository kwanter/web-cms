import { beforeEach, describe, expect, it, vi } from "vitest";

const { getPostsMock, getHomepageMock } = vi.hoisted(() => ({
  getPostsMock: vi.fn(),
  getHomepageMock: vi.fn(),
}));

vi.mock("@/lib/cms-client", () => ({
  getPosts: getPostsMock,
  getHomepage: getHomepageMock,
}));

vi.mock("@/lib/cms-mappers", () => ({
  mapListingScreenData: (_posts: unknown, config: Record<string, unknown>) => ({
    ...config,
    items: [],
  }),
}));

function StubScreen() {
  return null;
}

import { createPostListingPage } from "./create-post-listing-page";

const baseConfig = {
  category: "berita",
  basePath: "/berita",
  metadataTitle: "Berita",
  metadataDescription: "Arsip berita pengadilan.",
  screen: StubScreen,
  screenData: {
    breadcrumb: "Berita",
    title: "Berita",
    prefix: "/berita",
  },
};

describe("createPostListingPage", () => {
  beforeEach(() => {
    getPostsMock
      .mockReset()
      .mockResolvedValue({ data: [], current_page: 1, last_page: 1 });
    getHomepageMock
      .mockReset()
      .mockResolvedValue({ settings: { tagline: "Melayani Sepenuh Hati" } });
  });

  it("passes the homepage tagline when the page opts in", async () => {
    const { default: Page } = createPostListingPage({
      ...baseConfig,
      includeFooterTagline: true,
    });

    const element = await Page({ searchParams: Promise.resolve({}) });

    expect(getHomepageMock).toHaveBeenCalled();
    expect(element.props.data.footerTagline).toBe("Melayani Sepenuh Hati");
  });

  it("skips the homepage request when the page does not opt in", async () => {
    const { default: Page } = createPostListingPage(baseConfig);

    const element = await Page({ searchParams: Promise.resolve({}) });

    expect(getHomepageMock).not.toHaveBeenCalled();
    expect(element.props.data.footerTagline).toBeUndefined();
  });
});
