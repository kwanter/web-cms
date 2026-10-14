import { beforeEach, describe, expect, it, vi } from "vitest";

const { getPreviewPostMock, getPreviewPageMock, getChromeMock, mapPostMock, mapPageMock } = vi.hoisted(() => ({
  getPreviewPostMock: vi.fn(),
  getPreviewPageMock: vi.fn(),
  getChromeMock: vi.fn(() => Promise.resolve({ settings: {} })),
  mapPostMock: vi.fn(() => ({ bodyHtml: "<p>post</p>" })),
  mapPageMock: vi.fn((_payload: unknown, _ketuaProfile?: unknown) => ({ bodyHtml: "<p>page</p>" })),
}));

vi.mock("next/navigation", () => ({ notFound: vi.fn() }));
vi.mock("@/components/public-pages", () => ({
  NewsDetailScreen: () => null,
  StaticPageScreen: () => null,
}));
vi.mock("@/lib/cms-client", () => ({
  getPreviewPost: getPreviewPostMock,
  getPreviewPage: getPreviewPageMock,
  getChrome: getChromeMock,
}));
vi.mock("@/lib/cms-mappers", () => ({
  mapPostDetailScreenData: mapPostMock,
  mapStaticPageScreenData: mapPageMock,
  mapChromeViewModel: (chrome: { settings: Record<string, unknown> }) => ({ settings: chrome.settings }),
}));

import PreviewPagePage from "./pages/[id]/page";
import PreviewPostPage from "./posts/[id]/page";

describe("signed preview pages", () => {
  beforeEach(() => {
    getPreviewPostMock.mockReset().mockResolvedValue({ id: 123 });
    getPreviewPageMock.mockReset().mockResolvedValue({ id: 7, page: { slug: "profil" } });
    getChromeMock.mockClear();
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

  it("skips the ketua profile read for non-ketua pages", async () => {
    await PreviewPagePage({
      params: Promise.resolve({ id: "7" }),
      searchParams: Promise.resolve({ signature: "b".repeat(64), expires: "1893456000" }),
    });

    expect(getChromeMock).not.toHaveBeenCalled();
    expect(mapPageMock.mock.calls[0][1]).toBeUndefined();
  });

  it("passes the configured ketua profile to the preview screen for pengantar-ketua", async () => {
    getPreviewPageMock.mockResolvedValue({ id: 7, page: { slug: "pengantar-ketua" } });
    getChromeMock.mockResolvedValue({
      settings: { ketua_greeting_image: "/storage/ketua/p.jpg", ketua_greeting_name: "Andi Hardiansyah" },
    });

    await PreviewPagePage({
      params: Promise.resolve({ id: "7" }),
      searchParams: Promise.resolve({ signature: "b".repeat(64), expires: "1893456000" }),
    });

    expect(getChromeMock).toHaveBeenCalled();
    const profile = mapPageMock.mock.calls[0][1] as { image: string; name: string };
    expect(profile.name).toBe("Andi Hardiansyah");
    expect(profile.image).toContain("/storage/ketua/p.jpg");
  });
});
