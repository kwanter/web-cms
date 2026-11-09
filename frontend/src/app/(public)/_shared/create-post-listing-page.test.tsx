import { beforeEach, describe, expect, it, vi } from "vitest";

const { getPostsMock, getHomepageMock } = vi.hoisted(() => ({
  getPostsMock: vi.fn(),
  getHomepageMock: vi.fn(),
}));

vi.mock("@/lib/cms-client", () => ({
  getPosts: getPostsMock,
  getHomepage: getHomepageMock,
}));

// `redirect` throws in a real render; capture the target instead.
const { redirectMock } = vi.hoisted(() => ({ redirectMock: vi.fn() }));
vi.mock("next/navigation", () => ({
  redirect: (href: string) => {
    redirectMock(href);
    throw new Error(`NEXT_REDIRECT:${href}`);
  },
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
    redirectMock.mockReset();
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

  it("sends an out-of-range page to the real last page", async () => {
    getPostsMock.mockResolvedValue({ data: [], current_page: 999, last_page: 2 });
    const { default: Page } = createPostListingPage(baseConfig);

    await expect(
      Page({ searchParams: Promise.resolve({ page: "999" }) }),
    ).rejects.toThrow("NEXT_REDIRECT:/berita?page=2");

    expect(redirectMock).toHaveBeenCalledWith("/berita?page=2");
  });

  it("renders a page inside the range without redirecting", async () => {
    getPostsMock.mockResolvedValue({ data: [], current_page: 2, last_page: 3 });
    const { default: Page } = createPostListingPage(baseConfig);

    await Page({ searchParams: Promise.resolve({ page: "2" }) });

    expect(redirectMock).not.toHaveBeenCalled();
  });

  it("normalises a non-numeric page to 1 before fetching", async () => {
    const { default: Page } = createPostListingPage(baseConfig);

    await Page({ searchParams: Promise.resolve({ page: "abc" }) });

    expect(getPostsMock).toHaveBeenCalledWith("berita", 1);
    expect(redirectMock).not.toHaveBeenCalled();
  });
});
