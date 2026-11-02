import { adminRequest } from "./core";

import type { AdminGalleryItem, AdminPaginatedResponse } from "@/lib/cms-admin-types";

// ── Gallery Items ──────────────────────────────────────────────

export async function listGalleryItems(params?: {
  page?: number;
  media_type?: string;
  is_active?: boolean;
  search?: string;
}): Promise<AdminPaginatedResponse<AdminGalleryItem>> {
  return adminRequest<AdminPaginatedResponse<AdminGalleryItem>>('admin/gallery', {
    searchParams: {
      page: params?.page,
      media_type: params?.media_type,
      is_active: params?.is_active === undefined ? undefined : params.is_active ? '1' : '0',
      search: params?.search,
    },
  });
}

export async function showGalleryItem(id: number): Promise<AdminGalleryItem> {
  return adminRequest<AdminGalleryItem>(`admin/gallery/${id}`);
}

export async function softDeleteGalleryItem(id: number): Promise<{ message: string; trash_expires_at: string }> {
  return adminRequest<{ message: string; trash_expires_at: string }>(`admin/gallery/${id}`, {
    method: 'DELETE',
  });
}

export async function restoreGalleryItem(id: number): Promise<AdminGalleryItem> {
  return adminRequest<AdminGalleryItem>(`admin/gallery/${id}/restore`, {
    method: 'POST',
  });
}

export async function forceDeleteGalleryItem(id: number): Promise<void> {
  await adminRequest<{ message: string }>(`admin/gallery/${id}`, {
    method: 'DELETE',
    searchParams: { force: '1' },
  });
}

export async function getTrashedGalleryItems(params?: {
  page?: number;
  search?: string;
}): Promise<AdminPaginatedResponse<AdminGalleryItem>> {
  return adminRequest<AdminPaginatedResponse<AdminGalleryItem>>('admin/gallery/trash', {
    searchParams: {
      page: params?.page,
      search: params?.search,
    },
  });
}

export async function emptyGalleryTrash(): Promise<{ deleted: number; protected: number }> {
  return adminRequest<{ deleted: number; protected: number }>(`admin/gallery/empty-trash`, {
    method: 'DELETE',
  });
}

/**
 * Permanently delete the selected trashed gallery items. `protected` counts
 * backing media files kept because they are still in use.
 */
export async function bulkForceDeleteGalleryItems(
  ids: number[],
): Promise<{ deleted: number; protected: number }> {
  return adminRequest<{ deleted: number; protected: number }>('admin/gallery/bulk-force-delete', {
    method: 'POST',
    body: { ids },
  });
}
