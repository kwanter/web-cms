import { AdminApiError, adminFormRequest, adminRequest } from "./core";

import type { AdminMediaFile } from "@/lib/cms-admin-types";

export const MAX_MEDIA_UPLOAD_BYTES = 100 * 1024 * 1024;
export const CHUNK_UPLOAD_THRESHOLD_BYTES = 4 * 1024 * 1024;

export type ChunkUploadContext = "library" | "gallery" | "gallery_batch" | "replace";

export interface ChunkUploadOptions {
  context: ChunkUploadContext;
  replaceMediaFileId?: number;
  keepMetadata?: boolean;
  altText?: string;
  description?: string;
  onProgress?: (percent: number) => void;
  signal?: AbortSignal;
  /** Retry backoff delays in ms (inject `[0, 0]` in tests). */
  retryDelaysMs?: readonly number[];
}

interface InitUploadResponse {
  data: {
    upload_id: string;
    chunk_size: number;
    total_chunks: number;
    max_file_size: number;
    expires_at: string;
  };
}

interface CompleteUploadResponse {
  data?: AdminMediaFile;
  file?: AdminMediaFile;
}

const DEFAULT_RETRY_DELAYS_MS: readonly number[] = [500, 1500];
const RETRYABLE_CHUNK_STATUSES = new Set([502, 503, 504]);

export function validateMediaUploadSize(file: File): void {
  if (file.size === 0) {
    throw new Error("Berkas kosong tidak dapat diunggah.");
  }
  if (file.size > MAX_MEDIA_UPLOAD_BYTES) {
    throw new Error("Ukuran berkas melebihi batas maksimal 100 MB.");
  }
}

function isAbortError(error: unknown): boolean {
  return error instanceof Error && error.name === "AbortError";
}

function isRetryableChunkError(error: unknown, signal?: AbortSignal): boolean {
  if (signal?.aborted || isAbortError(error)) {
    return false;
  }
  if (error instanceof AdminApiError) {
    return RETRYABLE_CHUNK_STATUSES.has(error.status);
  }
  return error instanceof Error;
}

function sleepWithAbort(ms: number, signal?: AbortSignal): Promise<void> {
  if (ms <= 0) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const onAbort = () => {
      clearTimeout(timer);
      reject(new DOMException("Aborted", "AbortError"));
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

async function sendChunkWithRetry(
  uploadId: string,
  chunkIndex: number,
  blob: Blob,
  filename: string,
  retryDelaysMs: readonly number[],
  signal?: AbortSignal,
): Promise<void> {
  for (let attempt = 0; ; attempt += 1) {
    if (signal?.aborted) {
      throw new DOMException("Aborted", "AbortError");
    }

    const formData = new FormData();
    formData.append("chunk", blob, `${filename}.part${chunkIndex}`);

    try {
      await adminFormRequest(`admin/media-files/uploads/${uploadId}/chunks/${chunkIndex}`, {
        formData,
        signal,
      });
      return;
    } catch (error) {
      const delayMs = retryDelaysMs[attempt];
      if (delayMs === undefined || !isRetryableChunkError(error, signal)) {
        throw error;
      }
      await sleepWithAbort(delayMs, signal);
    }
  }
}

export async function uploadFileChunked(
  file: File,
  options: ChunkUploadOptions,
): Promise<AdminMediaFile> {
  validateMediaUploadSize(file);

  if (options.signal?.aborted) {
    throw new DOMException("Aborted", "AbortError");
  }

  const initPayload: Record<string, unknown> = {
    filename: file.name,
    size: file.size,
    context: options.context,
  };
  if (options.replaceMediaFileId !== undefined) {
    initPayload.replace_media_file_id = options.replaceMediaFileId;
  }

  const initRes = await adminRequest<InitUploadResponse>("admin/media-files/uploads", {
    method: "POST",
    body: initPayload,
    signal: options.signal,
  });

  const { upload_id: uploadId, chunk_size: chunkSize, total_chunks: totalChunks } = initRes.data;
  const retryDelays = options.retryDelaysMs ?? DEFAULT_RETRY_DELAYS_MS;

  try {
    for (let i = 0; i < totalChunks; i += 1) {
      const start = i * chunkSize;
      const end = Math.min(file.size, start + chunkSize);
      const blob = file.slice(start, end);

      await sendChunkWithRetry(
        uploadId,
        i,
        blob,
        file.name,
        retryDelays,
        options.signal,
      );

      options.onProgress?.(Math.min(95, Math.round(((i + 1) / totalChunks) * 95)));
    }

    const completeBody: Record<string, unknown> = {};
    if (options.altText !== undefined) completeBody.alt_text = options.altText;
    if (options.description !== undefined) completeBody.description = options.description;
    if (options.keepMetadata !== undefined) completeBody.keep_metadata = options.keepMetadata;

    const completeRes = await adminRequest<CompleteUploadResponse>(
      `admin/media-files/uploads/${uploadId}/complete`,
      {
        method: "POST",
        body: completeBody,
        timeoutMs: 120_000,
        signal: options.signal,
      },
    );

    const mediaFile = completeRes.data ?? completeRes.file;
    if (!mediaFile) {
      throw new Error("Respons server tidak memuat data berkas unggahan.");
    }

    options.onProgress?.(100);
    return mediaFile;
  } catch (error) {
    try {
      await adminRequest<void>(`admin/media-files/uploads/${uploadId}`, {
        method: "DELETE",
      });
    } catch {
      // Best-effort abort cleanup; surface original error.
    }
    throw error;
  }
}
