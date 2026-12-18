import {
  CHUNK_UPLOAD_THRESHOLD_BYTES,
  MAX_MEDIA_UPLOAD_BYTES,
  type ChunkUploadContext,
  type ChunkUploadOptions,
  uploadFileChunked,
  validateMediaUploadSize,
} from "./chunked-upload";
import {
  adminBlobRequest,
  adminBytesRequest,
  adminFormRequest,
  adminRequest,
} from "./core";

export {
  CHUNK_UPLOAD_THRESHOLD_BYTES,
  MAX_MEDIA_UPLOAD_BYTES,
  type ChunkUploadContext,
  type ChunkUploadOptions,
  uploadFileChunked,
  validateMediaUploadSize,
};

import type {
  AdminErrorResponse,
  AdminMediaFile,
  AdminMediaFileStats,
  AdminPaginatedResponse,
  AdminResourceResponse,
  FileUsage,
} from "@/lib/cms-admin-types";

// ── Media Files ───────────────────────────────────────────────

export interface MediaFilesListParams {
  page?: number;
  per_page?: number;
  type?: "image" | "video" | "pdf" | "document";
  search?: string;
  signal?: AbortSignal;
}

export async function listMediaFiles(
  params?: MediaFilesListParams,
): Promise<AdminPaginatedResponse<AdminMediaFile>> {
  const searchParams = new URLSearchParams();
  if (params?.page) searchParams.append("page", params.page.toString());
  if (params?.per_page) searchParams.append("per_page", params.per_page.toString());
  if (params?.type) searchParams.append("type", params.type);
  if (params?.search) searchParams.append("search", params.search);

  const query = searchParams.toString();
  return adminRequest<AdminPaginatedResponse<AdminMediaFile>>(
    `admin/media-files${query ? `?${query}` : ""}`,
    { signal: params?.signal },
  );
}

export async function getMediaFileStats(): Promise<AdminMediaFileStats> {
  return adminRequest<AdminMediaFileStats>("admin/media-files/stats");
}

export async function getMediaFile(id: number): Promise<AdminResourceResponse<AdminMediaFile>> {
  return adminRequest<AdminResourceResponse<AdminMediaFile>>(`admin/media-files/${id}`);
}

export async function uploadMediaFile(
  file: File,
  options?: { onProgress?: (percent: number) => void; signal?: AbortSignal },
): Promise<AdminMediaFile> {
  validateMediaUploadSize(file);

  if (file.size > CHUNK_UPLOAD_THRESHOLD_BYTES) {
    return uploadFileChunked(file, {
      context: "library",
      onProgress: options?.onProgress,
      signal: options?.signal,
    });
  }

  const formData = new FormData();
  formData.append("file", file);

  const res = await adminFormRequest<AdminResourceResponse<AdminMediaFile>>(
    "admin/media-files",
    { formData, signal: options?.signal },
  );
  options?.onProgress?.(100);
  return res.data;
}

export async function deleteMediaFile(id: number): Promise<void> {
  return adminRequest<void>(`admin/media-files/${id}`, {
    method: "DELETE",
  });
}

export async function bulkDeleteMediaFiles(ids: number[]): Promise<{ deleted: number }> {
  return adminRequest<{ deleted: number }>("admin/media-files/bulk-delete", {
    method: "POST",
    body: { ids },
  });
}

// ── Enhanced Media File Operations ─────────────────────────────

export async function updateFileMetadata(
  id: number,
  data: {
    alt_text?: string;
    description?: string;
    is_favorite?: boolean;
  }
): Promise<AdminMediaFile> {
  const res = await adminRequest<AdminResourceResponse<AdminMediaFile>>(`admin/media-files/${id}`, {
    method: 'PATCH',
    body: data,
  });
  return res.data;
}

export async function moveFileToTrash(id: number): Promise<AdminMediaFile> {
  return adminRequest<AdminMediaFile>(`admin/media-files/${id}/trash`, {
    method: 'POST',
  });
}

// Trash management with enhanced filters
export async function getTrashedMediaFiles(params?: {
  page?: number;
  per_page?: number;
  type?: string;
  search?: string;
}): Promise<AdminPaginatedResponse<AdminMediaFile>> {
  const searchParams = new URLSearchParams();
  if (params?.page) searchParams.set('page', params.page.toString());
  if (params?.per_page) searchParams.set('per_page', params.per_page.toString());
  if (params?.type) searchParams.set('type', params.type);
  if (params?.search) searchParams.set('search', params.search);

  const query = searchParams.toString();
  return adminRequest<AdminPaginatedResponse<AdminMediaFile>>(
    `admin/media-files/trash${query ? `?${query}` : ''}`,
  );
}

export async function restoreMediaFile(id: number): Promise<void> {
  await adminRequest<void>(`admin/media-files/${id}/restore`, {
    method: 'POST',
  });
}

export async function bulkRestoreMediaFiles(ids: number[]): Promise<{ restored: number }> {
  return adminRequest<{ restored: number }>('admin/media-files/bulk-restore', {
    method: 'POST',
    body: { ids },
  });
}

export async function bulkToggleFileFavorite(ids: number[], isFavorite: boolean): Promise<void> {
  await adminRequest<void>('admin/media-files/bulk-favorite', {
    method: 'POST',
    body: { ids, is_favorite: isFavorite },
  });
}

export async function bulkTrashMediaFiles(ids: number[]): Promise<void> {
  await adminRequest<void>('admin/media-files/bulk-trash', {
    method: 'POST',
    body: { ids },
  });
}

export async function bulkDownloadMediaFiles(ids: number[]): Promise<void> {
  const blob = await adminBlobRequest("admin/media-files/bulk-download", {
    method: 'POST',
    body: { ids },
  });
  const downloadUrl = window.URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = downloadUrl;
  a.download = `media-files-${Date.now()}.zip`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.URL.revokeObjectURL(downloadUrl);
}

export async function emptyTrash(): Promise<{ deleted: number; protected: number[] }> {
  return adminRequest<{ deleted: number; protected: number[] }>('admin/media-files/empty-trash', {
    method: 'POST',
  });
}

/**
 * Permanently delete the selected trashed media files. Files still referenced
 * by posts, collections, or homepage slides are kept and returned in
 * `protected`.
 */
export async function bulkForceDeleteMediaFiles(
  ids: number[],
): Promise<{ deleted: number; protected: number[] }> {
  return adminRequest<{ deleted: number; protected: number[] }>(
    'admin/media-files/bulk-force-delete',
    { method: 'POST', body: { ids } },
  );
}

export async function getFileUsage(id: number): Promise<FileUsage> {
  return adminRequest<FileUsage>(`admin/media-files/${id}/usage`);
}

export async function toggleFileFavorite(id: number, isFavorite: boolean): Promise<AdminMediaFile> {
  const res = await adminRequest<AdminResourceResponse<AdminMediaFile>>(`admin/media-files/${id}`, {
    method: 'PATCH',
    body: { is_favorite: !isFavorite },
  });
  return res.data;
}

export async function renameMediaFile(id: number, filename: string): Promise<void> {
  await adminRequest<void>(`admin/media-files/${id}/rename`, {
    method: 'PATCH',
    body: { filename },
  });
}

export async function replaceMediaFile(
  id: number,
  file: File,
  keepMetadata: boolean,
  options?: { onProgress?: (percent: number) => void; signal?: AbortSignal },
): Promise<void> {
  validateMediaUploadSize(file);

  if (file.size > CHUNK_UPLOAD_THRESHOLD_BYTES) {
    await uploadFileChunked(file, {
      context: "replace",
      replaceMediaFileId: id,
      keepMetadata,
      onProgress: options?.onProgress,
      signal: options?.signal,
    });
    return;
  }

  const formData = new FormData();
  formData.append('file', file);
  formData.append('keep_metadata', keepMetadata.toString());

  await adminFormRequest<void>(`admin/media-files/${id}/replace`, {
    formData,
    signal: options?.signal,
  });
  options?.onProgress?.(100);
}

export async function downloadMediaFile(id: number, filename: string): Promise<void> {
  const blob = await adminBlobRequest(`admin/media-files/${id}/download`);
  const downloadUrl = window.URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = downloadUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.URL.revokeObjectURL(downloadUrl);
}

/**
 * Resolve a stored attachment path to its MediaFile id through the
 * authenticated admin seam (Gate: update on the owning post). Used by the
 * editor PDF chip before fetching private bytes — no public listing involved.
 */
export async function resolveAdminPdfFileId(params: {
  path: string;
  postType: "post" | "page";
  postId: number;
}): Promise<number> {
  const searchParams = new URLSearchParams({
    path: params.path,
    post_type: params.postType,
    post_id: String(params.postId),
  });
  const response = await adminRequest<{ id: number }>(
    `admin/media-files/resolve-pdf?${searchParams.toString()}`,
  );
  return response.id;
}

/** Fetch private PDF bytes for an authorized MediaFile id (admin session). */
export async function fetchMediaFileBytes(id: number): Promise<Uint8Array> {
  return adminBytesRequest(`admin/media-files/${id}/download`);
}

export type BulkRenameMode = 'pattern' | 'replace';

export interface BulkRenameResult {
  id: number;
  old_name: string;
  new_name: string;
}

export async function bulkRenameFiles(
  ids: number[],
  mode: BulkRenameMode,
  options: {
    pattern?: string;
    find?: string;
    replace?: string;
  }
): Promise<{ results: BulkRenameResult[] }> {
  return adminRequest<{ results: BulkRenameResult[] }>('admin/media-files/bulk-rename', {
    method: 'POST',
    body: { ids, mode, ...options },
  });
}
