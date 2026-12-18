import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const ORIGINAL_BASE_URL = process.env.NEXT_PUBLIC_BACKEND_API_BASE_URL;

function jsonResponse(body: unknown): Response {
  return {
    ok: true,
    status: 200,
    json: async () => body,
    text: async () => JSON.stringify(body),
  } as Response;
}

beforeEach(() => {
  vi.resetModules();
  process.env.NEXT_PUBLIC_BACKEND_API_BASE_URL = "http://backend.test/api/v1";
});

afterEach(() => {
  process.env.NEXT_PUBLIC_BACKEND_API_BASE_URL = ORIGINAL_BASE_URL;
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("WordPress import admin client", () => {
  it("dispatches media import queue payload with posts-only resume controls", async () => {
    const fetchMock = vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
      if (init?.method === "POST") {
        return jsonResponse({
          message: "queued",
          queue: "imports",
          base_url: "https://old.test",
          page: 3,
          limit: 25,
          only_type: "post",
          with_pages: false,
          force: true,
        });
      }

      return jsonResponse({ csrf_token: "test-token" });
    });
    vi.stubGlobal("fetch", fetchMock);

    const { dispatchWordPressMediaImport } = await import("@/lib/cms-admin-client");

    await dispatchWordPressMediaImport({
      base_url: "https://old.test",
      page: 3,
      limit: 25,
      force: true,
      only_type: "post",
      with_pages: false,
    });

    expect(fetchMock).toHaveBeenCalledTimes(2);
    const [url, init] = fetchMock.mock.calls[1];

    expect(String(url)).toBe("http://backend.test/api/v1/admin/wordpress-import/import-media");
    expect(init?.method).toBe("POST");
    expect(new Headers(init?.headers).get("X-CSRF-TOKEN")).toBe("test-token");
    expect(JSON.parse(String(init?.body))).toEqual({
      base_url: "https://old.test",
      page: 3,
      limit: 25,
      force: true,
      only_type: "post",
      with_pages: false,
    });
  });
});
