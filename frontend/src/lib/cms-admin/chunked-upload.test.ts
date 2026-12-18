import { afterEach, describe, expect, it, vi } from "vitest";

import {
  CHUNK_UPLOAD_THRESHOLD_BYTES,
  MAX_MEDIA_UPLOAD_BYTES,
  uploadFileChunked,
  validateMediaUploadSize,
} from "@/lib/cms-admin/chunked-upload";
import { AdminApiError } from "@/lib/cms-admin/core";
import { replaceMediaFile, uploadMediaFile } from "@/lib/cms-admin/media";

import type { AdminMediaFile } from "@/lib/cms-admin-types";

const sampleMedia: AdminMediaFile = {
  id: 42,
  filename: "video.mp4",
  original_name: "video.mp4",
  mime_type: "video/mp4",
  size: 5 * 1024 * 1024,
  disk: "public",
  path: "media/video.mp4",
  url: "/storage/media/video.mp4",
  is_favorite: false,
  uploaded_by: 1,
  created_at: "2026-12-18T00:00:00Z",
  updated_at: "2026-12-18T00:00:00Z",
};

function sizedFile(name: string, size: number, type = "video/mp4"): File {
  const file = new File(["header"], name, { type });
  Object.defineProperty(file, "size", { value: size });
  // Ensure slice works cleanly on virtual sized files in jsdom
  file.slice = (start = 0, end = size) =>
    new Blob([new Uint8Array(Math.max(0, Math.min(end, size) - start))], { type });
  return file;
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("chunked upload client & 413 error handling", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("maps HTTP 413 without payload message to a localized 100 MB error", () => {
    const err = new AdminApiError(413, null);
    expect(err.status).toBe(413);
    expect(err.message).toContain("100 MB");
  });

  it("rejects empty files and files over 100 MiB client-side before any network call", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    const empty = new File([], "empty.mp4", { type: "video/mp4" });
    expect(() => validateMediaUploadSize(empty)).toThrow("kosong");

    const huge = sizedFile("huge.mp4", MAX_MEDIA_UPLOAD_BYTES + 1);
    expect(() => validateMediaUploadSize(huge)).toThrow("100 MB");
    await expect(uploadMediaFile(huge)).rejects.toThrow("100 MB");
    await expect(replaceMediaFile(7, huge, true)).rejects.toThrow("100 MB");

    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("uses direct uploadMediaFile for files up to the 4 MiB threshold", async () => {
    const fetchMock = vi.fn(async (target: RequestInfo | URL) => {
      if (String(target).includes("auth/csrf-token")) {
        return jsonResponse({ csrf_token: "tok" });
      }
      if (String(target).endsWith("/admin/media-files")) {
        return jsonResponse({ data: sampleMedia }, 201);
      }
      return jsonResponse({}, 404);
    });
    vi.stubGlobal("fetch", fetchMock);

    const progress: number[] = [];
    const smallFile = sizedFile("small.png", CHUNK_UPLOAD_THRESHOLD_BYTES, "image/png");
    const result = await uploadMediaFile(smallFile, {
      onProgress: (p) => progress.push(p),
    });

    expect(result.id).toBe(42);
    expect(progress).toEqual([100]);
    const apiPaths = fetchMock.mock.calls.map(([u]) => String(u));
    expect(apiPaths.some((u) => u.endsWith("/admin/media-files"))).toBe(true);
    expect(apiPaths.some((u) => u.includes("/media-files/uploads"))).toBe(false);
  });

  it("uploads files above 4 MiB in sequential chunks and completes", async () => {
    const chunkSize = 5 * 1024 * 1024;
    const fileSize = 6 * 1024 * 1024;
    const chunkIndexesSeen: number[] = [];

    const fetchMock = vi.fn(async (target: RequestInfo | URL, init?: RequestInit) => {
      const url = String(target);
      if (url.includes("auth/csrf-token")) {
        return jsonResponse({ csrf_token: "tok" });
      }
      if (url.endsWith("/admin/media-files/uploads")) {
        return jsonResponse(
          {
            data: {
              upload_id: "550e8400-e29b-41d4-a716-446655440000",
              chunk_size: chunkSize,
              total_chunks: 2,
              max_file_size: MAX_MEDIA_UPLOAD_BYTES,
              expires_at: "2026-12-18T12:00:00Z",
            },
          },
          201,
        );
      }
      const chunkMatch = url.match(/\/chunks\/(\d+)$/);
      if (chunkMatch) {
        chunkIndexesSeen.push(Number(chunkMatch[1]));
        const body = init?.body as FormData;
        expect(body.get("chunk")).toBeTruthy();
        return jsonResponse({ data: { chunk_index: Number(chunkMatch[1]) } });
      }
      if (url.endsWith("/complete")) {
        return jsonResponse({ data: { ...sampleMedia, size: fileSize } }, 201);
      }
      return jsonResponse({}, 404);
    });
    vi.stubGlobal("fetch", fetchMock);

    const progress: number[] = [];
    const file = sizedFile("ptsp.mp4", fileSize);
    const result = await uploadMediaFile(file, {
      onProgress: (p) => progress.push(p),
    });

    expect(result.size).toBe(fileSize);
    expect(chunkIndexesSeen).toEqual([0, 1]);
    expect(progress).toEqual([48, 95, 100]);
  });

  it("retries transient 503 chunk failure without aborting and aborts cleanly on terminal 422", async () => {
    let chunk0Attempts = 0;
    const calls: string[] = [];

    const fetchMock = vi.fn(async (target: RequestInfo | URL, init?: RequestInit) => {
      const url = String(target);
      calls.push(`${init?.method ?? "GET"} ${url}`);
      if (url.includes("auth/csrf-token")) {
        return jsonResponse({ csrf_token: "tok" });
      }
      if (url.endsWith("/admin/media-files/uploads")) {
        return jsonResponse(
          {
            data: {
              upload_id: "550e8400-e29b-41d4-a716-446655440001",
              chunk_size: 5 * 1024 * 1024,
              total_chunks: 2,
              max_file_size: MAX_MEDIA_UPLOAD_BYTES,
              expires_at: "2026-12-18T12:00:00Z",
            },
          },
          201,
        );
      }
      if (url.endsWith("/chunks/0")) {
        chunk0Attempts += 1;
        if (chunk0Attempts === 1) {
          return jsonResponse({ message: "Gateway busy" }, 503);
        }
        return jsonResponse({ data: { chunk_index: 0 } });
      }
      if (url.endsWith("/chunks/1")) {
        return jsonResponse({ message: "Invalid chunk" }, 422);
      }
      if (init?.method === "DELETE" && url.includes("550e8400-e29b-41d4-a716-446655440001")) {
        return new Response(null, { status: 204 });
      }
      return jsonResponse({}, 404);
    });
    vi.stubGlobal("fetch", fetchMock);

    const file = sizedFile("retry-test.mp4", 6 * 1024 * 1024);
    await expect(
      uploadFileChunked(file, {
        context: "gallery",
        retryDelaysMs: [0, 0],
      }),
    ).rejects.toThrow("Invalid chunk");

    expect(chunk0Attempts).toBe(2);
    // 422 on chunk 1 must NOT retry and MUST send best-effort DELETE abort
    expect(calls.filter((c) => c.endsWith("/chunks/1"))).toHaveLength(1);
    expect(calls.some((c) => c.startsWith("DELETE ") && c.endsWith("550e8400-e29b-41d4-a716-446655440001"))).toBe(true);
  });

  it("aborts upload session cleanly when AbortSignal cancels mid-upload", async () => {
    const controller = new AbortController();
    const deleteCalls: string[] = [];

    const fetchMock = vi.fn(async (target: RequestInfo | URL, init?: RequestInit) => {
      const url = String(target);
      if (url.includes("auth/csrf-token")) {
        return jsonResponse({ csrf_token: "tok" });
      }
      if (url.endsWith("/admin/media-files/uploads")) {
        return jsonResponse(
          {
            data: {
              upload_id: "550e8400-e29b-41d4-a716-446655440002",
              chunk_size: 5 * 1024 * 1024,
              total_chunks: 2,
              max_file_size: MAX_MEDIA_UPLOAD_BYTES,
              expires_at: "2026-12-18T12:00:00Z",
            },
          },
          201,
        );
      }
      if (url.endsWith("/chunks/0")) {
        controller.abort();
        return jsonResponse({ data: { chunk_index: 0 } });
      }
      if (init?.method === "DELETE") {
        deleteCalls.push(url);
        return new Response(null, { status: 204 });
      }
      return jsonResponse({}, 404);
    });
    vi.stubGlobal("fetch", fetchMock);

    const file = sizedFile("abort.mp4", 6 * 1024 * 1024);
    await expect(
      uploadFileChunked(file, {
        context: "library",
        signal: controller.signal,
        retryDelaysMs: [0],
      }),
    ).rejects.toMatchObject({ name: "AbortError" });

    expect(deleteCalls).toHaveLength(1);
  });

  it("routes replaceMediaFile through chunked upload with replace context when over threshold", async () => {
    let initBody: Record<string, unknown> | null = null;
    let completeBody: Record<string, unknown> | null = null;

    const fetchMock = vi.fn(async (target: RequestInfo | URL, init?: RequestInit) => {
      const url = String(target);
      if (url.includes("auth/csrf-token")) {
        return jsonResponse({ csrf_token: "tok" });
      }
      if (url.endsWith("/admin/media-files/uploads")) {
        initBody = JSON.parse(String(init?.body)) as Record<string, unknown>;
        return jsonResponse(
          {
            data: {
              upload_id: "550e8400-e29b-41d4-a716-446655440003",
              chunk_size: 5 * 1024 * 1024,
              total_chunks: 2,
              max_file_size: MAX_MEDIA_UPLOAD_BYTES,
              expires_at: "2026-12-18T12:00:00Z",
            },
          },
          201,
        );
      }
      if (url.includes("/chunks/")) {
        return jsonResponse({ data: { chunk_index: 0 } });
      }
      if (url.endsWith("/complete")) {
        completeBody = JSON.parse(String(init?.body)) as Record<string, unknown>;
        return jsonResponse({ message: "File replaced", file: sampleMedia });
      }
      return jsonResponse({}, 404);
    });
    vi.stubGlobal("fetch", fetchMock);

    const file = sizedFile("replacement.mp4", 6 * 1024 * 1024);
    await replaceMediaFile(99, file, false);

    expect(initBody).toMatchObject({
      context: "replace",
      replace_media_file_id: 99,
      filename: "replacement.mp4",
    });
    expect(completeBody).toMatchObject({ keep_metadata: false });
  });
});
