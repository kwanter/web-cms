import { beforeEach, describe, expect, it, vi } from "vitest";

const { unstableCacheSpy, transportSpy } = vi.hoisted(() => ({
  unstableCacheSpy: vi.fn((load: unknown, _keys: string[], _options: unknown) => load),
  transportSpy: vi.fn(async (_options?: unknown): Promise<unknown> => ({ settings: {}, navigation: { header: [], footer: [] }, visitor_stats: {} })),
}));

vi.mock("next/cache", () => ({
  unstable_cache: (load: unknown, keys: string[], options: unknown) => unstableCacheSpy(load, keys, options),
}));

vi.mock("@/lib/cms-transport", async () => {
  const actual = await vi.importActual<Record<string, unknown>>("@/lib/cms-transport");

  return { ...actual, signedCmsRequestWithRetry: transportSpy };
});

import { cachedPublicRead, PUBLIC_READ_REVALIDATE_SECONDS } from "@/lib/cms-cache";
import { getChrome, getGallery, getPosts, getPreviewPost } from "@/lib/cms-client";

describe("cachedPublicRead", () => {
  beforeEach(() => {
    unstableCacheSpy.mockClear();
    unstableCacheSpy.mockImplementation((load: unknown) => load);
  });

  it("registers the loader with the public read TTL and tag", async () => {
    const load = vi.fn(async () => ({ ok: true }));
    const cached = cachedPublicRead(() => ["thing"], load);

    await expect(cached()).resolves.toEqual({ ok: true });

    expect(load).toHaveBeenCalledTimes(1);
    expect(unstableCacheSpy).toHaveBeenCalledTimes(1);
    const [, keys, options] = unstableCacheSpy.mock.calls[0] as [unknown, string[], { revalidate: number; tags: string[] }];
    expect(keys).toEqual(["thing"]);
    expect(options.revalidate).toBe(PUBLIC_READ_REVALIDATE_SECONDS);
    expect(options.tags).toEqual(["cms-public"]);
  });

  it("builds the cache key from the call arguments", () => {
    const cached = cachedPublicRead((category?: string, page?: number) => ["posts", category ?? "", String(page ?? 1)], async (_category?: string, _page?: number) => null);

    void cached("berita", 2);

    const keys = unstableCacheSpy.mock.calls[0]?.[1] as string[];
    expect(keys).toEqual(["posts", "berita", "2"]);
  });

  it("separates different arguments into different keys", () => {
    const cached = cachedPublicRead((slug: string) => ["post", slug], async () => null);

    void cached("alpha");
    void cached("beta");

    const keys = unstableCacheSpy.mock.calls.map((call) => call[1] as string[]);
    expect(keys).toEqual([
      ["post", "alpha"],
      ["post", "beta"],
    ]);
  });
});

describe("public readers use the Next data cache", () => {
  beforeEach(() => {
    unstableCacheSpy.mockClear();
    unstableCacheSpy.mockImplementation((load: unknown) => load);
    transportSpy.mockClear();
  });

  it("caches the chrome payload", async () => {
    await getChrome();

    expect(unstableCacheSpy).toHaveBeenCalledTimes(1);
    expect(transportSpy).toHaveBeenCalledWith(expect.objectContaining({ path: "chrome" }));
  });

  it("caches the posts listing with its query in the key", async () => {
    transportSpy.mockResolvedValueOnce({ data: [], current_page: 1, last_page: 1, total: 0 });

    await getPosts("berita", 2);

    const keys = unstableCacheSpy.mock.calls.at(-1)?.[1] as string[];
    expect(keys).toEqual(["posts", "category=berita&page=2"]);
    expect(transportSpy).toHaveBeenCalledWith(
      expect.objectContaining({ path: "posts", query: { category: "berita", page: 2 } }),
    );
  });

  it("shares the first gallery page per tab until public invalidation", async () => {
    const entries = new Map<string, unknown>();
    unstableCacheSpy.mockImplementation((load, keys) => async () => {
      const key = JSON.stringify(keys);
      if (!entries.has(key)) entries.set(key, await (load as () => Promise<unknown>)());
      return entries.get(key);
    });
    const empty = { data: [], total: 0 };
    const photo = { data: [{ title: "Photo" }], total: 1 };
    transportSpy.mockResolvedValueOnce(photo).mockResolvedValueOnce(empty).mockResolvedValueOnce(photo);

    expect(await getGallery(1, "photo")).toEqual(photo);
    expect(await getGallery(1, "photo")).toEqual(photo);
    expect(await getGallery(1, "video")).toEqual(empty);
    expect(await getGallery(1, "video")).toEqual(empty);
    expect(await getGallery(1, "all")).toEqual(photo);
    expect(await getGallery()).toEqual(photo);
    expect(transportSpy).toHaveBeenCalledTimes(3);
    expect(entries.size).toBe(3);
    for (const [, , options] of unstableCacheSpy.mock.calls) {
      expect(options).toEqual({ revalidate: 30, tags: ["cms-public"] });
    }

    entries.clear();
    transportSpy.mockResolvedValueOnce(empty);
    expect(await getGallery(1, "photo")).toEqual(empty);
    expect(transportSpy).toHaveBeenCalledTimes(4);
  });

  it("bypasses the gallery cache on deeper pages", async () => {
    await getGallery(2, "video");
    await getGallery(2, "video");
    expect(unstableCacheSpy).not.toHaveBeenCalled();
    expect(transportSpy).toHaveBeenCalledTimes(2);
  });

  it("propagates gallery failures and retries the next read", async () => {
    transportSpy.mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce({ data: [] });
    await expect(getGallery(1, "all")).rejects.toThrow("offline");
    await expect(getGallery(1, "all")).resolves.toEqual({ data: [] });
  });

  it("never caches a signed preview read", async () => {
    await getPreviewPost("7", "sig", "2099-01-01T00:00:00Z");

    expect(unstableCacheSpy).not.toHaveBeenCalled();
    expect(transportSpy).toHaveBeenCalledWith(expect.objectContaining({ path: "previews/posts/7" }));
  });
});
