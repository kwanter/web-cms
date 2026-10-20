import { afterEach, expect, it, vi } from "vitest";

import { GET } from "./route";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

it("uses the fixed public API for the shared same-origin health alias", async () => {
  vi.stubEnv("BACKEND_API_BASE_URL", "https://public-api.example.test/api/v1/public");
  vi.stubEnv("NEXT_PUBLIC_BACKEND_API_BASE_URL", "https://cms-api.example.test/api/v1");
  const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(Response.json({ maintenance: false }));
  vi.stubGlobal("fetch", fetchMock);

  const response = await GET();

  expect(await response.json()).toEqual({ status: "ok", maintenance: false });
  expect(response.headers.get("cache-control")).toContain("no-store");
  expect(fetchMock).toHaveBeenCalledWith("https://public-api.example.test/api/v1/health", expect.objectContaining({
    cache: "no-store",
    redirect: "manual",
  }));
});
