import { adminRequest } from "./core";

import type {
  AdminCollection,
  AdminMediaFile,
  AdminPaginatedResponse,
  AdminResourceResponse,
} from "@/lib/cms-admin-types";

// ── Collections ────────────────────────────────────────────────

export async function listCollections(params?: {
  page?: number;
  per_page?: number;
  search?: string;
}): Promise<AdminPaginatedResponse<AdminCollection>> {
  const searchParams = new URLSearchParams();
  if (params?.page) searchParams.set('page', params.page.toString());
  if (params?.per_page) searchParams.set('per_page', params.per_page.toString());
  if (params?.search) searchParams.set('search', params.search);

  const query = searchParams.toString();
  return adminRequest<AdminPaginatedResponse<AdminCollection>>(
    `admin/collections${query ? `?${query}` : ''}`,
  );
}

export async function createCollection(data: {
  name: string;
  slug?: string;
  description?: string;
}): Promise<AdminCollection> {
  const res = await adminRequest<AdminResourceResponse<AdminCollection>>('admin/collections', {
    method: 'POST',
    body: data,
  });
  return res.data;
}

export async function getCollection(id: number): Promise<AdminCollection> {
  const res = await adminRequest<AdminResourceResponse<AdminCollection>>(`admin/collections/${id}`);
  return res.data;
}

export async function updateCollection(
  id: number,
  data: {
    name?: string;
    slug?: string;
    description?: string;
  }
): Promise<AdminCollection> {
  const res = await adminRequest<AdminResourceResponse<AdminCollection>>(`admin/collections/${id}`, {
    method: 'PATCH',
    body: data,
  });
  return res.data;
}

export async function deleteCollection(id: number): Promise<void> {
  await adminRequest<void>(`admin/collections/${id}`, {
    method: 'DELETE',
  });
}

export async function getCollectionMedia(
  collectionId: number,
  params?: { page?: number; per_page?: number }
): Promise<AdminPaginatedResponse<AdminMediaFile>> {
  const searchParams = new URLSearchParams();
  if (params?.page) searchParams.set('page', params.page.toString());
  if (params?.per_page) searchParams.set('per_page', params.per_page.toString());

  const query = searchParams.toString();
  return adminRequest<AdminPaginatedResponse<AdminMediaFile>>(
    `admin/collections/${collectionId}/media${query ? `?${query}` : ''}`,
  );
}

export async function addFilesToCollection(
  collectionId: number,
  mediaIds: number[]
): Promise<{ added: number }> {
  return adminRequest<{ added: number }>(`admin/collections/${collectionId}/media`, {
    method: 'POST',
    body: { media_ids: mediaIds },
  });
}

export async function removeFileFromCollection(
  collectionId: number,
  mediaId: number
): Promise<void> {
  await adminRequest<void>(`admin/collections/${collectionId}/media`, {
    method: 'DELETE',
    body: { media_id: mediaId },
  });
}
