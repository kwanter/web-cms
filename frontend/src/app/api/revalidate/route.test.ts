import { beforeEach, describe, expect, it, vi } from "vitest";

const { revalidateTagSpy, revalidatePathSpy } = vi.hoisted(() => ({
  revalidateTagSpy: vi.fn(),
  revalidatePathSpy: vi.fn(),
}));

vi.mock("next/cache", () => ({
  revalidateTag: revalidateTagSpy,
  revalidatePath: revalidatePathSpy,
  unstable_cache: (load: unknown) => load,
}));

const SECRET = "revalidate-secret-under-test";

async function loadRoute() {
  vi.resetModules();

  return import("@/app/api/revalidate/route");
}

function post(secret?: string): Request {
  return new Request("https://new.pn-tanahgrogot.go.id/api/revalidate", {
    method: "POST",
    headers: secret === undefined ? {} : { "x-revalidate-secret": secret },
  });
}

describe("POST /api/revalidate", () => {
  beforeEach(() => {
    revalidateTagSpy.mockClear();
    revalidatePathSpy.mockClear();
    process.env.FRONTEND_REVALIDATE_SECRET = SECRET;
  });

  it("rejects a request without the secret", async () => {
    const { POST } = await loadRoute();

    const response = await POST(post());

    expect(response.status).toBe(401);
    expect(revalidateTagSpy).not.toHaveBeenCalled();
    expect(revalidatePathSpy).not.toHaveBeenCalled();
  });

  it("rejects a wrong secret", async () => {
    const { POST } = await loadRoute();

    const response = await POST(post("wrong-secret"));

    expect(response.status).toBe(401);
    expect(revalidateTagSpy).not.toHaveBeenCalled();
  });

  it("fails closed when the deployment has no secret configured", async () => {
    delete process.env.FRONTEND_REVALIDATE_SECRET;
    const { POST } = await loadRoute();

    const response = await POST(post(SECRET));

    expect(response.status).toBe(401);
    expect(revalidateTagSpy).not.toHaveBeenCalled();
  });

  it("flushes the public read tag and the route cache on a valid call", async () => {
    const { POST } = await loadRoute();

    const response = await POST(post(SECRET));

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ ok: true });
    expect(revalidateTagSpy).toHaveBeenCalledWith("cms-public", { expire: 0 });
    expect(revalidatePathSpy).toHaveBeenCalledWith("/", "layout");
  });
});
