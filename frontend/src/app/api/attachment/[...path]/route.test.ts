import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { GET, HEAD } from "./route";

function ctx(path: string[]): { params: Promise<{ path: string[] }> } {
  return { params: Promise.resolve({ path }) };
}

const upstreamPdf = () =>
  new Response("PDFBYTES", { status: 200, headers: { "Content-Type": "application/pdf" } });

const fetchMock = vi.fn();

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubEnv("BACKEND_API_BASE_URL", "https://api.example.go.id/api/v1/public");
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("GET /api/attachment/[...path]", () => {
  it("streams the upstream attachment with inline disposition (AC-006)", async () => {
    fetchMock.mockResolvedValue(upstreamPdf());

    const response = await GET(new Request("https://test.test/api/attachment/attachments/report.pdf"), ctx(["attachments", "report.pdf"]));
    const text = await response.text();

    expect(response.status).toBe(200);
    expect(text).toBe("PDFBYTES");
    expect(response.headers.get("content-type")).toBe("application/pdf");
    expect(response.headers.get("content-disposition")).toBe("inline");
    expect(fetchMock).toHaveBeenCalledWith("https://api.example.go.id/storage/attachments/report.pdf", {
      cache: "no-store", redirect: "manual",
    });
  });

  it("rejects traversal attempts before any upstream call (AC-007)", async () => {
    const response = await GET(new Request("https://test.test/api/attachment/x"), ctx(["attachments", "..", ".env"]));

    expect(response.status).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("pins the upstream to the configured server API base and never to the request host", async () => {
    // The browser must never supply the proxy's upstream origin: the upstream
    // is always the server-only BACKEND_API_BASE_URL (public API origin).
    fetchMock.mockResolvedValue(upstreamPdf());

    const response = await GET(
      new Request("https://attacker.example/api/attachment/attachments/report.pdf"),
      ctx(["attachments", "report.pdf"]),
    );

    expect(response.status).toBe(200);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [upstreamUrl] = fetchMock.mock.calls[0] as [string];
    expect(upstreamUrl).toBe("https://api.example.go.id/storage/attachments/report.pdf");
    expect(upstreamUrl).not.toContain("attacker.example");
  });

  it("rejects PDF traversal without leaking a response body", async () => {
    const response = await GET(
      new Request("https://test.test/api/attachment/x"),
      ctx(["attachments", "..", "report.pdf"]),
    );

    expect(response.status).toBe(400);
    expect(await response.text()).toBe("");
    expect(response.headers.get("content-type")).toBeNull();
    expect(response.headers.get("cache-control")).toContain("no-store");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("rejects a disallowed PDF filename without leaking a response body", async () => {
    const response = await GET(
      new Request("https://test.test/api/attachment/x"),
      ctx(["attachments", ".report.pdf"]),
    );

    expect(response.status).toBe(403);
    expect(await response.text()).toBe("");
    expect(response.headers.get("content-type")).toBeNull();
    expect(response.headers.get("cache-control")).toContain("no-store");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("rejects paths outside the attachments prefix (AC-007)", async () => {
    const response = await GET(new Request("https://test.test/api/attachment/x"), ctx(["uploads", "x.pdf"]));

    expect(response.status).toBe(403);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("rejects filenames outside the safe charset (SEC-001)", async () => {
    const response = await GET(new Request("https://test.test/api/attachment/x"), ctx(["attachments", "re port.pdf"]));

    expect(response.status).toBe(403);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("rejects query strings before any upstream call (SEC-001)", async () => {
    const response = await GET(
      new Request("https://test.test/api/attachment/attachments/report.pdf?download=1"),
      ctx(["attachments", "report.pdf"]),
    );

    expect(response.status).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("returns 502 when the upstream fetch fails (AC-008)", async () => {
    fetchMock.mockRejectedValue(new Error("boom"));

    const response = await GET(new Request("https://test.test/api/attachment/x"), ctx(["attachments", "report.pdf"]));

    expect(response.status).toBe(502);
    expect(response.headers.get("cache-control")).toContain("no-store");
  });

  it("returns a bodyless no-store PDF error when the backend origin is misconfigured", async () => {
    vi.stubEnv("BACKEND_API_BASE_URL", "not-a-url");

    const response = await GET(
      new Request("https://test.test/api/attachment/attachments/report.pdf"),
      ctx(["attachments", "report.pdf"]),
    );

    expect(response.status).toBe(500);
    expect(await response.text()).toBe("");
    expect(response.headers.get("content-type")).toBeNull();
    expect(response.headers.get("cache-control")).toContain("private");
    expect(response.headers.get("cache-control")).toContain("no-store");
    expect(response.headers.get("x-content-type-options")).toBe("nosniff");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("preserves the existing body for a non-PDF backend configuration error", async () => {
    vi.stubEnv("BACKEND_API_BASE_URL", "not-a-url");

    const response = await GET(
      new Request("https://test.test/api/attachment/attachments/readme.txt"),
      ctx(["attachments", "readme.txt"]),
    );

    expect(response.status).toBe(500);
    expect(await response.text()).toBe("Server misconfigured");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("keeps non-PDF upstream failures as 502 (AC-008)", async () => {
    fetchMock.mockResolvedValue(new Response("nope", { status: 404 }));

    const response = await GET(new Request("https://test.test/api/attachment/x"), ctx(["attachments", "minutes.txt"]));

    expect(response.status).toBe(502);
  });

  it("turns a denied PDF into a bodyless no-store 404", async () => {
    fetchMock.mockResolvedValue(new Response("sensitive upstream error", { status: 404 }));

    const response = await GET(
      new Request("https://test.test/api/attachment/attachments/report.pdf"),
      ctx(["attachments", "report.pdf"]),
    );

    expect(response.status).toBe(404);
    expect(await response.text()).toBe("");
    expect(response.headers.get("content-type")).toBeNull();
    expect(response.headers.get("cache-control")).toContain("no-store");
  });

  it("does not expose upstream HTML through an approved PDF path", async () => {
    fetchMock.mockResolvedValue(new Response("<script>bad</script>", {
      status: 200,
      headers: { "Content-Type": "text/html" },
    }));

    const response = await GET(
      new Request("https://test.test/api/attachment/attachments/report.pdf"),
      ctx(["attachments", "report.pdf"]),
    );

    expect(response.status).toBe(404);
    expect(await response.text()).toBe("");
    expect(response.headers.get("content-type")).toBeNull();
  });

  it("rejects a lookalike PDF content type", async () => {
    fetchMock.mockResolvedValue(new Response("wrong bytes", {
      status: 200,
      headers: { "Content-Type": "application/pdf-malicious" },
    }));

    const response = await GET(
      new Request("https://test.test/api/attachment/attachments/report.pdf"),
      ctx(["attachments", "report.pdf"]),
    );

    expect(response.status).toBe(404);
    expect(await response.text()).toBe("");
  });

  it("marks published PDF bytes private and no-store", async () => {
    fetchMock.mockResolvedValue(upstreamPdf());

    const response = await GET(
      new Request("https://test.test/api/attachment/attachments/report.pdf"),
      ctx(["attachments", "report.pdf"]),
    );

    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toContain("private");
    expect(response.headers.get("cache-control")).toContain("no-store");
    expect(await response.text()).toBe("PDFBYTES");
  });

  it("does not cache upstream PDF bytes whose filename has a different extension", async () => {
    fetchMock.mockResolvedValue(new Response("PDFBYTES", {
      status: 200,
      headers: { "Content-Type": "application/pdf" },
    }));

    const response = await GET(
      new Request("https://test.test/api/attachment/attachments/legacy.bin"),
      ctx(["attachments", "legacy.bin"]),
    );

    expect(response.status).toBe(200);
    expect(await response.text()).toBe("PDFBYTES");
    expect(response.headers.get("cache-control")).toContain("private");
    expect(response.headers.get("cache-control")).toContain("no-store");
  });

  it("forwards a PDF HEAD request without sending a response body", async () => {
    fetchMock.mockResolvedValue(new Response(null, {
      status: 200,
      headers: { "Content-Type": "application/pdf", "Content-Length": "32768", "Accept-Ranges": "bytes" },
    }));

    const response = await HEAD(
      new Request("https://test.test/api/attachment/attachments/report.pdf", { method: "HEAD" }),
      ctx(["attachments", "report.pdf"]),
    );

    expect(response.status).toBe(200);
    expect(await response.text()).toBe("");
    expect(response.headers.get("content-length")).toBe("32768");
    expect(response.headers.get("cache-control")).toContain("no-store");
    expect(fetchMock).toHaveBeenCalledWith("https://api.example.go.id/storage/attachments/report.pdf", {
      method: "HEAD", cache: "no-store", redirect: "manual",
    });
  });

  it("rejects PDF multi-range requests before fetching", async () => {
    const response = await GET(
      new Request("https://test.test/api/attachment/attachments/report.pdf", {
        headers: { Range: "bytes=0-4,10-15" },
      }),
      ctx(["attachments", "report.pdf"]),
    );

    expect(response.status).toBe(400);
    expect(await response.text()).toBe("");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("forwards one suffix Range and returns the upstream bodyless 416", async () => {
    fetchMock.mockResolvedValue(new Response(null, {
      status: 416,
      headers: {
        "Content-Range": "bytes */8",
        "Accept-Ranges": "bytes",
        "X-Content-Type-Options": "nosniff",
      },
    }));

    const response = await GET(
      new Request("https://test.test/api/attachment/attachments/report.pdf", {
        headers: { Range: "bytes=-4" },
      }),
      ctx(["attachments", "report.pdf"]),
    );

    expect(response.status).toBe(416);
    expect(await response.text()).toBe("");
    expect(response.headers.get("content-range")).toBe("bytes */8");
    expect(response.headers.get("accept-ranges")).toBe("bytes");
    expect(response.headers.get("x-content-type-options")).toBe("nosniff");
    expect(response.headers.get("cache-control")).toContain("no-store");
    expect(fetchMock).toHaveBeenCalledWith("https://api.example.go.id/storage/attachments/report.pdf", {
      headers: { Range: "bytes=-4" }, cache: "no-store", redirect: "manual",
    });
  });

  it("streams library media files through the same-origin proxy (AC-008)", async () => {
    fetchMock.mockResolvedValue(upstreamPdf());

    const response = await GET(
      new Request("https://test.test/api/attachment/media/aB3xY9zQ/2026/09/laporan.pdf"),
      ctx(["media", "aB3xY9zQ", "2026", "09", "laporan.pdf"]),
    );

    expect(response.status).toBe(200);
    expect(fetchMock).toHaveBeenCalledWith(
      "https://api.example.go.id/storage/media/aB3xY9zQ/2026/09/laporan.pdf",
      { cache: "no-store", redirect: "manual" },
    );
  });

  it("rejects dot-leading segments (AC-011)", async () => {
    const response = await GET(new Request("https://test.test/api/attachment/x"), ctx(["attachments", ".env"]));

    expect(response.status).toBe(403);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("rejects dot segments mid-path (AC-011)", async () => {
    const response = await GET(
      new Request("https://test.test/api/attachment/x"),
      ctx(["media", "aB3xY9zQ", ".", "x.pdf"]),
    );

    expect(response.status).toBe(403);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("rejects non-allowlisted roots like livewire-tmp (AC-010)", async () => {
    const response = await GET(new Request("https://test.test/api/attachment/x"), ctx(["livewire-tmp", "x"]));

    expect(response.status).toBe(403);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("forwards the client Range header and passes the upstream 206 through (AC-018)", async () => {
    fetchMock.mockResolvedValue(
      new Response("PARTIAL", {
        status: 206,
        headers: {
          "Content-Type": "application/pdf",
          "Content-Range": "bytes 0-99/4338219",
          "Accept-Ranges": "bytes",
          "Content-Length": "100",
        },
      }),
    );

    const response = await GET(
      new Request("https://test.test/api/attachment/media/aB3xY9zQ/2026/09/laporan.pdf", {
        headers: { Range: "bytes=0-99" },
      }),
      ctx(["media", "aB3xY9zQ", "2026", "09", "laporan.pdf"]),
    );

    expect(response.status).toBe(206);
    expect(response.headers.get("content-range")).toBe("bytes 0-99/4338219");
    expect(response.headers.get("accept-ranges")).toBe("bytes");
    expect(fetchMock).toHaveBeenCalledWith("https://api.example.go.id/storage/media/aB3xY9zQ/2026/09/laporan.pdf", {
      headers: { Range: "bytes=0-99" },
      cache: "no-store",
      redirect: "manual",
    });
  });

  it("preserves non-PDF video Range transport without PDF fetch options", async () => {
    fetchMock.mockResolvedValue(new Response("VIDEO", {
      status: 206,
      headers: { "Content-Type": "video/mp4", "Content-Range": "bytes 0-4/500" },
    }));

    const response = await GET(
      new Request("https://test.test/api/attachment/media/aB3xY9zQ/2026/09/clip.mp4", {
        headers: { Range: "bytes=0-4" },
      }),
      ctx(["media", "aB3xY9zQ", "2026", "09", "clip.mp4"]),
    );

    expect(response.status).toBe(206);
    expect(response.headers.get("content-range")).toBe("bytes 0-4/500");
    expect(await response.text()).toBe("VIDEO");
    expect(response.headers.get("cache-control")).toBeNull();
    expect(response.headers.get("x-content-type-options")).toBe("nosniff");
    expect(fetchMock).toHaveBeenCalledWith("https://api.example.go.id/storage/media/aB3xY9zQ/2026/09/clip.mp4", {
      headers: { Range: "bytes=0-4" },
    });
  });

  it("preserves a non-PDF upstream 416 with its range headers", async () => {
    fetchMock.mockResolvedValue(
      new Response(null, {
        status: 416,
        headers: { "Content-Range": "bytes */500", "Accept-Ranges": "bytes" },
      }),
    );

    const response = await GET(
      new Request("https://test.test/api/attachment/media/aB3xY9zQ/2026/09/clip.mp4", {
        headers: { Range: "bytes=999-1000" },
      }),
      ctx(["media", "aB3xY9zQ", "2026", "09", "clip.mp4"]),
    );

    expect(response.status).toBe(416);
    expect(response.headers.get("content-range")).toBe("bytes */500");
    expect(response.headers.get("accept-ranges")).toBe("bytes");
    expect(response.headers.get("x-content-type-options")).toBe("nosniff");
    expect(await response.text()).toBe("");
  });

  it("refuses script-executable upstream content on non-PDF paths", async () => {
    fetchMock.mockResolvedValue(
      new Response("<svg onload=alert(1)></svg>", {
        status: 200,
        headers: { "Content-Type": "image/svg+xml" },
      }),
    );

    const response = await GET(
      new Request("https://test.test/api/attachment/media/aB3xY9zQ/2026/09/logo.svg"),
      ctx(["media", "aB3xY9zQ", "2026", "09", "logo.svg"]),
    );

    expect(response.status).toBe(403);
    expect(await response.text()).toBe("");
    expect(response.headers.get("cache-control")).toContain("no-store");
    expect(response.headers.get("x-content-type-options")).toBe("nosniff");
  });

  it("refuses upstream HTML on non-PDF paths", async () => {
    fetchMock.mockResolvedValue(
      new Response("<html><script>alert(1)</script></html>", {
        status: 200,
        headers: { "Content-Type": "text/html; charset=utf-8" },
      }),
    );

    const response = await GET(
      new Request("https://test.test/api/attachment/media/aB3xY9zQ/2026/09/page.html"),
      ctx(["media", "aB3xY9zQ", "2026", "09", "page.html"]),
    );

    expect(response.status).toBe(403);
    expect(await response.text()).toBe("");
  });

  it("keeps document downloads passing through with nosniff", async () => {
    fetchMock.mockResolvedValue(
      new Response("DOCX", {
        status: 200,
        headers: {
          "Content-Type": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
          "Content-Disposition": "attachment; filename=standar.docx",
        },
      }),
    );

    const response = await GET(
      new Request("https://test.test/api/attachment/media/aB3xY9zQ/2026/09/standar.docx"),
      ctx(["media", "aB3xY9zQ", "2026", "09", "standar.docx"]),
    );

    expect(response.status).toBe(200);
    expect(response.headers.get("x-content-type-options")).toBe("nosniff");
    expect(await response.text()).toBe("DOCX");
  });

  it("announces Content-Length and Accept-Ranges on the 200 path (AC-023)", async () => {
    fetchMock.mockResolvedValue(
      new Response("PDFBYTES", {
        status: 200,
        headers: { "Content-Type": "application/pdf", "Accept-Ranges": "bytes", "Content-Length": "8" },
      }),
    );

    const response = await GET(
      new Request("https://test.test/api/attachment/attachments/report.pdf"),
      ctx(["attachments", "report.pdf"]),
    );

    expect(response.status).toBe(200);
    expect(response.headers.get("accept-ranges")).toBe("bytes");
    expect(response.headers.get("content-length")).toBe("8");
  });

  it("passes an upstream 200 through unchanged even when the client sent Range (AC-019)", async () => {
    fetchMock.mockResolvedValue(upstreamPdf());

    const response = await GET(
      new Request("https://test.test/api/attachment/attachments/report.pdf", {
        headers: { Range: "bytes=0-99" },
      }),
      ctx(["attachments", "report.pdf"]),
    );

    expect(response.status).toBe(200);
    expect(response.headers.get("content-range")).toBeNull();
  });

  it("does not memoize a published grant after upstream revokes the PDF (T04)", async () => {
    fetchMock
      .mockResolvedValueOnce(upstreamPdf())
      .mockResolvedValueOnce(new Response("revoked", { status: 404 }));

    const first = await GET(
      new Request("https://test.test/api/attachment/attachments/report.pdf"),
      ctx(["attachments", "report.pdf"]),
    );

    expect(first.status).toBe(200);
    expect(await first.text()).toBe("PDFBYTES");
    expect(first.headers.get("content-type")).toBe("application/pdf");

    const second = await GET(
      new Request("https://test.test/api/attachment/attachments/report.pdf"),
      ctx(["attachments", "report.pdf"]),
    );

    expect(second.status).toBe(404);
    expect(await second.text()).toBe("");
    expect(second.headers.get("content-type")).toBeNull();
    expect(second.headers.get("cache-control")).toContain("private");
    expect(second.headers.get("cache-control")).toContain("no-store");
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      "https://api.example.go.id/storage/attachments/report.pdf",
      { cache: "no-store", redirect: "manual" },
    );
  });

  it("rechecks revoked PDFs on new HEAD and Range proxy requests (T04)", async () => {
    fetchMock
      .mockResolvedValueOnce(new Response(null, {
        status: 200,
        headers: { "Content-Type": "application/pdf", "Content-Length": "8" },
      }))
      .mockResolvedValueOnce(new Response("revoked", { status: 404 }))
      .mockResolvedValueOnce(new Response("PART", {
        status: 206,
        headers: {
          "Content-Type": "application/pdf",
          "Content-Length": "4",
          "Content-Range": "bytes 0-3/8",
        },
      }))
      .mockResolvedValueOnce(new Response("revoked", { status: 404 }));

    const headBeforeRevocation = await HEAD(
      new Request("https://test.test/api/attachment/attachments/report.pdf", { method: "HEAD" }),
      ctx(["attachments", "report.pdf"]),
    );
    expect(headBeforeRevocation.status).toBe(200);
    expect(await headBeforeRevocation.text()).toBe("");

    const headAfterRevocation = await HEAD(
      new Request("https://test.test/api/attachment/attachments/report.pdf", { method: "HEAD" }),
      ctx(["attachments", "report.pdf"]),
    );
    expect(headAfterRevocation.status).toBe(404);
    expect(await headAfterRevocation.text()).toBe("");
    expect(headAfterRevocation.headers.get("content-type")).toBeNull();
    expect(headAfterRevocation.headers.get("cache-control")).toContain("private");
    expect(headAfterRevocation.headers.get("cache-control")).toContain("no-store");

    const rangeBeforeRevocation = await GET(
      new Request("https://test.test/api/attachment/attachments/report.pdf", {
        headers: { Range: "bytes=0-3" },
      }),
      ctx(["attachments", "report.pdf"]),
    );
    expect(rangeBeforeRevocation.status).toBe(206);
    expect(await rangeBeforeRevocation.text()).toBe("PART");

    const rangeAfterRevocation = await GET(
      new Request("https://test.test/api/attachment/attachments/report.pdf", {
        headers: { Range: "bytes=0-3" },
      }),
      ctx(["attachments", "report.pdf"]),
    );
    expect(rangeAfterRevocation.status).toBe(404);
    expect(await rangeAfterRevocation.text()).toBe("");
    expect(rangeAfterRevocation.headers.get("content-type")).toBeNull();
    expect(rangeAfterRevocation.headers.get("cache-control")).toContain("private");
    expect(rangeAfterRevocation.headers.get("cache-control")).toContain("no-store");

    expect(fetchMock).toHaveBeenCalledTimes(4);
    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      "https://api.example.go.id/storage/attachments/report.pdf",
      { method: "HEAD", cache: "no-store", redirect: "manual" },
    );
    expect(fetchMock).toHaveBeenNthCalledWith(
      4,
      "https://api.example.go.id/storage/attachments/report.pdf",
      { headers: { Range: "bytes=0-3" }, cache: "no-store", redirect: "manual" },
    );
  });

  describe("signed preview proof query (T05)", () => {
    const postsProof = `kind=posts&id=123&expires=1893456000&signature=${"a".repeat(64)}`;
    const pagesProof = `kind=pages&id=7&expires=1893456000&signature=${"b".repeat(64)}`;

    it("forwards a valid posts proof exactly with no-store manual (T05)", async () => {
      fetchMock.mockResolvedValue(upstreamPdf());

      const response = await GET(
        new Request(`https://test.test/api/attachment/attachments/report.pdf?${postsProof}`),
        ctx(["attachments", "report.pdf"]),
      );
      const text = await response.text();

      expect(response.status).toBe(200);
      expect(text).toBe("PDFBYTES");
      expect(fetchMock).toHaveBeenCalledWith(
        `https://api.example.go.id/storage/attachments/report.pdf?${postsProof}`,
        { cache: "no-store", redirect: "manual" },
      );
    });

    it("forwards a valid pages proof exactly with no-store manual (T05)", async () => {
      fetchMock.mockResolvedValue(upstreamPdf());

      const response = await GET(
        new Request(`https://test.test/api/attachment/attachments/report.pdf?${pagesProof}`),
        ctx(["attachments", "report.pdf"]),
      );

      expect(response.status).toBe(200);
      expect(await response.text()).toBe("PDFBYTES");
      expect(fetchMock).toHaveBeenCalledWith(
        `https://api.example.go.id/storage/attachments/report.pdf?${pagesProof}`,
        { cache: "no-store", redirect: "manual" },
      );
    });

    it("applies protected PDF delivery to MIME-marked extensionless preview paths", async () => {
      fetchMock.mockResolvedValue(upstreamPdf());

      const response = await GET(
        new Request(`https://test.test/api/attachment/media/aB3xY9zQ/2026/09/manual?${postsProof}`),
        ctx(["media", "aB3xY9zQ", "2026", "09", "manual"]),
      );

      expect(response.status).toBe(200);
      expect(response.headers.get("content-type")).toBe("application/pdf");
      expect(response.headers.get("cache-control")).toContain("private");
      expect(response.headers.get("cache-control")).toContain("no-store");
      expect(fetchMock).toHaveBeenCalledWith(
        `https://api.example.go.id/storage/media/aB3xY9zQ/2026/09/manual?${postsProof}`,
        { cache: "no-store", redirect: "manual" },
      );
    });

    it("rejects malformed proof on an extensionless path without upstream fetch", async () => {
      const response = await GET(
        new Request(
          "https://test.test/api/attachment/media/aB3xY9zQ/2026/09/manual?kind=posts&id=123&expires=1893456000&signature=bad",
        ),
        ctx(["media", "aB3xY9zQ", "2026", "09", "manual"]),
      );

      expect(response.status).toBe(400);
      expect(await response.text()).toBe("");
      expect(response.headers.get("content-type")).toBeNull();
      expect(response.headers.get("cache-control")).toContain("private");
      expect(response.headers.get("cache-control")).toContain("no-store");
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it("rejects malformed proof with a traversal path bodyless and without upstream fetch", async () => {
      const response = await GET(
        new Request(
          "https://test.test/api/attachment/attachments/manual?kind=posts&id=123&expires=1893456000&signature=bad",
        ),
        ctx(["attachments", "..", ".env"]),
      );

      expect(response.status).toBe(400);
      expect(await response.text()).toBe("");
      expect(response.headers.get("content-type")).toBeNull();
      expect(response.headers.get("cache-control")).toContain("private");
      expect(response.headers.get("cache-control")).toContain("no-store");
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it("forwards one valid Range alongside a valid proof (T05)", async () => {
      fetchMock.mockResolvedValue(
        new Response("PARTIAL", {
          status: 206,
          headers: {
            "Content-Type": "application/pdf",
            "Content-Range": "bytes 0-99/4338219",
            "Content-Length": "100",
          },
        }),
      );

      const response = await GET(
        new Request(`https://test.test/api/attachment/attachments/report.pdf?${postsProof}`, {
          headers: { Range: "bytes=0-99" },
        }),
        ctx(["attachments", "report.pdf"]),
      );

      expect(response.status).toBe(206);
      expect(response.headers.get("content-range")).toBe("bytes 0-99/4338219");
      expect(fetchMock).toHaveBeenCalledWith(
        `https://api.example.go.id/storage/attachments/report.pdf?${postsProof}`,
        { headers: { Range: "bytes=0-99" }, cache: "no-store", redirect: "manual" },
      );
    });

    it("forwards a valid posts proof on HEAD without a response body (T05)", async () => {
      fetchMock.mockResolvedValue(new Response(null, {
        status: 200,
        headers: { "Content-Type": "application/pdf", "Content-Length": "8" },
      }));

      const response = await HEAD(
        new Request(`https://test.test/api/attachment/attachments/report.pdf?${postsProof}`, {
          method: "HEAD",
        }),
        ctx(["attachments", "report.pdf"]),
      );

      expect(response.status).toBe(200);
      expect(await response.text()).toBe("");
      expect(fetchMock).toHaveBeenCalledWith(
        `https://api.example.go.id/storage/attachments/report.pdf?${postsProof}`,
        { method: "HEAD", cache: "no-store", redirect: "manual" },
      );
    });

    it("rejects unknown query keys without upstream fetch (T05)", async () => {
      const response = await GET(
        new Request(
          `https://test.test/api/attachment/attachments/report.pdf?${postsProof}&download=1`,
        ),
        ctx(["attachments", "report.pdf"]),
      );

      expect(response.status).toBe(400);
      expect(await response.text()).toBe("");
      expect(response.headers.get("content-type")).toBeNull();
      expect(response.headers.get("cache-control")).toContain("private");
      expect(response.headers.get("cache-control")).toContain("no-store");
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it("rejects duplicate proof keys without upstream fetch (T05)", async () => {
      const response = await GET(
        new Request(
          "https://test.test/api/attachment/attachments/report.pdf?kind=posts&kind=pages&id=123&expires=1893456000&signature=abcdef0123456789",
        ),
        ctx(["attachments", "report.pdf"]),
      );

      expect(response.status).toBe(400);
      expect(await response.text()).toBe("");
      expect(response.headers.get("content-type")).toBeNull();
      expect(response.headers.get("cache-control")).toContain("private");
      expect(response.headers.get("cache-control")).toContain("no-store");
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it("rejects an invalid proof kind without upstream fetch (T05)", async () => {
      const response = await GET(
        new Request(
          "https://test.test/api/attachment/attachments/report.pdf?kind=drafts&id=123&expires=1893456000&signature=abcdef0123456789",
        ),
        ctx(["attachments", "report.pdf"]),
      );

      expect(response.status).toBe(400);
      expect(await response.text()).toBe("");
      expect(response.headers.get("content-type")).toBeNull();
      expect(response.headers.get("cache-control")).toContain("private");
      expect(response.headers.get("cache-control")).toContain("no-store");
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it("rejects a missing proof field without upstream fetch (T05)", async () => {
      const response = await GET(
        new Request(
          "https://test.test/api/attachment/attachments/report.pdf?kind=posts&id=123&expires=1893456000",
        ),
        ctx(["attachments", "report.pdf"]),
      );

      expect(response.status).toBe(400);
      expect(await response.text()).toBe("");
      expect(response.headers.get("content-type")).toBeNull();
      expect(response.headers.get("cache-control")).toContain("private");
      expect(response.headers.get("cache-control")).toContain("no-store");
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it("rejects a malformed expires without upstream fetch (T05)", async () => {
      const response = await GET(
        new Request(
          "https://test.test/api/attachment/attachments/report.pdf?kind=posts&id=123&expires=not-a-number&signature=abcdef0123456789",
        ),
        ctx(["attachments", "report.pdf"]),
      );

      expect(response.status).toBe(400);
      expect(await response.text()).toBe("");
      expect(response.headers.get("content-type")).toBeNull();
      expect(response.headers.get("cache-control")).toContain("private");
      expect(response.headers.get("cache-control")).toContain("no-store");
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it("rejects a proof query on a non-PDF without leaking the backend response (T05)", async () => {
      fetchMock.mockResolvedValue(new Response("sensitive denial", { status: 404 }));

      const response = await GET(
        new Request(
          `https://test.test/api/attachment/media/aB3xY9zQ/2026/09/clip.mp4?${postsProof}`,
        ),
        ctx(["media", "aB3xY9zQ", "2026", "09", "clip.mp4"]),
      );

      expect(response.status).toBe(404);
      expect(await response.text()).toBe("");
      expect(response.headers.get("content-type")).toBeNull();
      expect(response.headers.get("cache-control")).toContain("private");
      expect(response.headers.get("cache-control")).toContain("no-store");
      expect(fetchMock).toHaveBeenCalledWith(
        `https://api.example.go.id/storage/media/aB3xY9zQ/2026/09/clip.mp4?${postsProof}`,
        { cache: "no-store", redirect: "manual" },
      );
    });

    it("uses an exact PDF hint for published extensionless paths and strips it upstream (T13)", async () => {
      fetchMock.mockResolvedValue(upstreamPdf());

      const response = await GET(
        new Request("https://test.test/api/attachment/media/aB3xY9zQ/2026/09/report.bin?pdf=1"),
        ctx(["media", "aB3xY9zQ", "2026", "09", "report.bin"]),
      );

      expect(response.status).toBe(200);
      expect(await response.text()).toBe("PDFBYTES");
      expect(response.headers.get("cache-control")).toContain("private");
      expect(response.headers.get("cache-control")).toContain("no-store");
      expect(fetchMock).toHaveBeenCalledWith(
        "https://api.example.go.id/storage/media/aB3xY9zQ/2026/09/report.bin",
        { cache: "no-store", redirect: "manual" },
      );
    });

    it("turns an extensionless hinted PDF denial into a bodyless no-store 404 (T13)", async () => {
      fetchMock.mockResolvedValue(new Response("sensitive denial", { status: 404 }));

      const response = await GET(
        new Request("https://test.test/api/attachment/media/aB3xY9zQ/2026/09/report.bin?pdf=1"),
        ctx(["media", "aB3xY9zQ", "2026", "09", "report.bin"]),
      );

      expect(response.status).toBe(404);
      expect(await response.text()).toBe("");
      expect(response.headers.get("content-type")).toBeNull();
      expect(response.headers.get("cache-control")).toContain("private");
      expect(response.headers.get("cache-control")).toContain("no-store");
      expect(fetchMock).toHaveBeenCalledWith(
        "https://api.example.go.id/storage/media/aB3xY9zQ/2026/09/report.bin",
        { cache: "no-store", redirect: "manual" },
      );
    });

    it("rejects malformed PDF hints without upstream fetch (T13)", async () => {
      const response = await GET(
        new Request("https://test.test/api/attachment/media/aB3xY9zQ/2026/09/report.bin?pdf=0"),
        ctx(["media", "aB3xY9zQ", "2026", "09", "report.bin"]),
      );

      expect(response.status).toBe(400);
      expect(await response.text()).toBe("");
      expect(response.headers.get("content-type")).toBeNull();
      expect(response.headers.get("cache-control")).toContain("private");
      expect(response.headers.get("cache-control")).toContain("no-store");
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it("rejects duplicate PDF hints without upstream fetch (T13)", async () => {
      const response = await GET(
        new Request("https://test.test/api/attachment/media/aB3xY9zQ/2026/09/report.bin?pdf=1&pdf=1"),
        ctx(["media", "aB3xY9zQ", "2026", "09", "report.bin"]),
      );

      expect(response.status).toBe(400);
      expect(await response.text()).toBe("");
      expect(response.headers.get("content-type")).toBeNull();
      expect(response.headers.get("cache-control")).toContain("private");
      expect(response.headers.get("cache-control")).toContain("no-store");
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it("keeps a PDF hint on a disallowed root bodyless and no-store (T13)", async () => {
      const response = await GET(
        new Request("https://test.test/api/attachment/uploads/report.bin?pdf=1"),
        ctx(["uploads", "report.bin"]),
      );

      expect(response.status).toBe(403);
      expect(await response.text()).toBe("");
      expect(response.headers.get("content-type")).toBeNull();
      expect(response.headers.get("cache-control")).toContain("no-store");
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it("forwards Range through the protected pipeline for a hinted PDF (T13)", async () => {
      fetchMock.mockResolvedValue(new Response("PART", {
        status: 206,
        headers: { "Content-Type": "application/pdf", "Content-Range": "bytes 0-3/8" },
      }));

      const response = await GET(
        new Request("https://test.test/api/attachment/media/aB3xY9zQ/2026/09/report.bin?pdf=1", {
          headers: { Range: "bytes=0-3" },
        }),
        ctx(["media", "aB3xY9zQ", "2026", "09", "report.bin"]),
      );

      expect(response.status).toBe(206);
      expect(response.headers.get("cache-control")).toContain("no-store");
      expect(fetchMock).toHaveBeenCalledWith(
        "https://api.example.go.id/storage/media/aB3xY9zQ/2026/09/report.bin",
        { headers: { Range: "bytes=0-3" }, cache: "no-store", redirect: "manual" },
      );
    });

    it("forwards HEAD through the protected pipeline for a hinted PDF (T13)", async () => {
      fetchMock.mockResolvedValue(new Response(null, {
        status: 200,
        headers: { "Content-Type": "application/pdf", "Content-Length": "8" },
      }));

      const response = await HEAD(
        new Request("https://test.test/api/attachment/media/aB3xY9zQ/2026/09/report.bin?pdf=1", {
          method: "HEAD",
        }),
        ctx(["media", "aB3xY9zQ", "2026", "09", "report.bin"]),
      );

      expect(response.status).toBe(200);
      expect(await response.text()).toBe("");
      expect(response.headers.get("cache-control")).toContain("no-store");
      expect(fetchMock).toHaveBeenCalledWith(
        "https://api.example.go.id/storage/media/aB3xY9zQ/2026/09/report.bin",
        { method: "HEAD", cache: "no-store", redirect: "manual" },
      );
    });
  });
});
