import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { GET } from "./route";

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
    expect(fetchMock).toHaveBeenCalledWith("https://api.example.go.id/storage/attachments/report.pdf");
  });

  it("rejects traversal attempts before any upstream call (AC-007)", async () => {
    const response = await GET(new Request("https://test.test/api/attachment/x"), ctx(["attachments", "..", ".env"]));

    expect(response.status).toBe(400);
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
  });

  it("returns 502 when the upstream response is not ok (AC-008)", async () => {
    fetchMock.mockResolvedValue(new Response("nope", { status: 404 }));

    const response = await GET(new Request("https://test.test/api/attachment/x"), ctx(["attachments", "report.pdf"]));

    expect(response.status).toBe(502);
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
    });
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
});
