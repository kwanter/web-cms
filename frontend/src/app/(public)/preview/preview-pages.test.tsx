import { beforeEach, describe, expect, it, vi } from "vitest";

const { getPreviewPostMock, getPreviewPageMock, mapPostMock, mapPageMock } = vi.hoisted(() => ({
  getPreviewPostMock: vi.fn(),
  getPreviewPageMock: vi.fn(),
  mapPostMock: vi.fn(() => ({ bodyHtml: "<p>post</p>" })),
  mapPageMock: vi.fn(() => ({ bodyHtml: "<p>page</p>" })),
}));

vi.mock("next/navigation", () => ({ notFound: vi.fn() }));
vi.mock("@/components/public-pages", () => ({
  NewsDetailScreen: () => null,
  StaticPageScreen: () => null,
}));
vi.mock("@/lib/cms-client", () => ({
  getPreviewPost: getPreviewPostMock,
  getPreviewPage: getPreviewPageMock,
}));
vi.mock("@/lib/cms-mappers", () => ({
  mapPostDetailScreenData: mapPostMock,
  mapStaticPageScreenData: mapPageMock,
}));

import PreviewPagePage from "./pages/[id]/page";
import PreviewPostPage from "./posts/[id]/page";

describe("signed preview pages", () => {
  beforeEach(() => {
    getPreviewPostMock.mockReset().mockResolvedValue({ id: 123 });
    getPreviewPageMock.mockReset().mockResolvedValue({ id: 7 });
    mapPostMock.mockClear();
    mapPageMock.mockClear();
  });

  it("passes canonical post proof to the shared preview screen", async () => {
    const element = await PreviewPostPage({
      params: Promise.resolve({ id: "123" }),
      searchParams: Promise.resolve({ signature: "a".repeat(64), expires: "1893456000" }),
    });

    expect(getPreviewPostMock).toHaveBeenCalledWith("123", "a".repeat(64), "1893456000");
    expect(element.props.previewProof).toEqual({
      kind: "posts",
      id: "123",
      expires: "1893456000",
      signature: "a".repeat(64),
    });
  });

  it("passes canonical page proof to the shared preview screen", async () => {
    const element = await PreviewPagePage({
      params: Promise.resolve({ id: "7" }),
      searchParams: Promise.resolve({ signature: "b".repeat(64), expires: "1893456000" }),
    });

    expect(getPreviewPageMock).toHaveBeenCalledWith("7", "b".repeat(64), "1893456000");
    expect(element.props.previewProof).toEqual({
      kind: "pages",
      id: "7",
      expires: "1893456000",
      signature: "b".repeat(64),
    });
  });
});
