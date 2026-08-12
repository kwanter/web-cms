import {
  ADMIN_API_BASE,
  adminRequest,
  ensureCsrfToken,
  getCsrfTokenFromCookie,
} from "./core";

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
  );
}

export async function getMediaFileStats(): Promise<AdminMediaFileStats> {
  return adminRequest<AdminMediaFileStats>("admin/media-files/stats");
}

export async function getMediaFile(id: number): Promise<AdminResourceResponse<AdminMediaFile>> {
  return adminRequest<AdminResourceResponse<AdminMediaFile>>(`admin/media-files/${id}`);
}

export async function uploadMediaFile(file: File): Promise<AdminMediaFile> {
  await ensureCsrfToken();
  const csrfToken = getCsrfTokenFromCookie();
  const csrfHeaders: Record<string, string> = csrfToken
    ? { "X-XSRF-TOKEN": csrfToken }
    : {};

  const formData = new FormData();
  formData.append("file", file);

  const baseUrl = ADMIN_API_BASE.endsWith("/")
    ? ADMIN_API_BASE
    : `${ADMIN_API_BASE}/`;
  const url = new URL(`admin/media-files`, baseUrl);

  const response = await fetch(url, {
    method: "POST",
    credentials: "include",
    headers: {
      Accept: "application/json",
      ...csrfHeaders,
    },
    body: formData,
  });

  if (!response.ok) {
    let errorData: AdminErrorResponse | null = null;
    try {
      errorData = await response.json();
    } catch {
      // non-JSON error body
    }
    throw new Error(`HTTP ${response.status}: ${response.statusText}`);
  }

  const result = await response.json();
  return result.data ?? result;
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
  return adminRequest<AdminMediaFile>(`admin/media-files/${id}`, {
    method: 'PATCH',
    body: data,
  });
}

export async function moveFileToTrash(id: number): Promise<AdminMediaFile> {
  return adminRequest<AdminMediaFile>(`admin/media-files/${id}/trash`, {
    method: 'POST',
  });
}

export async function restoreFile(id: number): Promise<AdminMediaFile> {
  return adminRequest<AdminMediaFile>(`admin/media-files/${id}/restore`, {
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
  const baseUrl = ADMIN_API_BASE.endsWith("/")
    ? ADMIN_API_BASE
    : `${ADMIN_API_BASE}/`;
  const url = new URL(`admin/media-files/bulk-download`, baseUrl);

  const response = await fetch(url, {
    method: 'POST',
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/zip',
    },
    body: JSON.stringify({ ids }),
  });

  if (!response.ok) {
    throw new Error(`HTTP ${response.status}: ${response.statusText}`);
  }

  const blob = await response.blob();
  const downloadUrl = window.URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = downloadUrl;
  a.download = `media-files-${Date.now()}.zip`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.URL.revokeObjectURL(downloadUrl);
}

export async function emptyTrash(): Promise<{ deleted: number }> {
  return adminRequest<{ deleted: number }>('admin/media-files/empty-trash', {
    method: 'POST',
  });
}

export async function getFileUsage(id: number): Promise<FileUsage> {
  return adminRequest<FileUsage>(`admin/media-files/${id}/usage`);
}

export async function toggleFileFavorite(id: number, isFavorite: boolean): Promise<AdminMediaFile> {
  return adminRequest<AdminMediaFile>(`admin/media-files/${id}`, {
    method: 'PATCH',
    body: { is_favorite: !isFavorite },
  });
}

export async function renameMediaFile(id: number, filename: string): Promise<void> {
  await adminRequest<void>(`admin/media-files/${id}/rename`, {
    method: 'PATCH',
    body: { filename },
  });
}

export async function replaceMediaFile(id: number, file: File, keepMetadata: boolean): Promise<void> {
  await ensureCsrfToken();
  const csrfToken = getCsrfTokenFromCookie();
  const csrfHeaders: Record<string, string> = csrfToken
    ? { "X-XSRF-TOKEN": csrfToken }
    : {};

  const formData = new FormData();
  formData.append('file', file);
  formData.append('keep_metadata', keepMetadata.toString());

  const baseUrl = ADMIN_API_BASE.endsWith("/")
    ? ADMIN_API_BASE
    : `${ADMIN_API_BASE}/`;
  const url = new URL(`admin/media-files/${id}/replace`, baseUrl);

  const response = await fetch(url, {
    method: 'POST',
    credentials: 'include',
    headers: {
      Accept: 'application/json',
      ...csrfHeaders,
    },
    body: formData,
  });

  if (!response.ok) {
    throw new Error(`HTTP ${response.status}: ${response.statusText}`);
  }
}

export async function downloadMediaFile(id: number, filename: string): Promise<void> {
  const baseUrl = ADMIN_API_BASE.endsWith("/")
    ? ADMIN_API_BASE
    : `${ADMIN_API_BASE}/`;
  const url = new URL(`admin/media-files/${id}/download`, baseUrl);

  const response = await fetch(url, {
    method: 'GET',
    credentials: 'include',
  });

  if (!response.ok) {
    throw new Error(`HTTP ${response.status}: ${response.statusText}`);
  }

  const blob = await response.blob();
  const downloadUrl = window.URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = downloadUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.URL.revokeObjectURL(downloadUrl);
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
