import { adminRequest } from "./core";

// ── Generic CRUD helpers ────────────────────────────────────

export async function adminList<T>(
  resource: string,
  params?: Record<string, string | number | undefined>,
  signal?: AbortSignal,
): Promise<T> {
  return adminRequest<T>(resource, { searchParams: params, signal });
}

export async function adminShow<T>(resource: string, id: number): Promise<T> {
  return adminRequest<T>(`${resource}/${id}`);
}

export async function adminCreate<T>(resource: string, data: unknown): Promise<T> {
  return adminRequest<T>(resource, { method: "POST", body: data });
}

export async function adminUpdate<T>(
  resource: string,
  id: number,
  data: unknown,
): Promise<T> {
  return adminRequest<T>(`${resource}/${id}`, {
    method: "PUT",
    body: data,
  });
}

export async function adminUpdateSettings(
  settings: Record<string, string>,
): Promise<{ message: string }> {
  const payload = Object.entries(settings).map(([key, value]) => ({ key, value }));
  return adminRequest<{ message: string }>("admin/settings", {
    method: "PUT",
    body: { settings: payload },
  });
}

export async function adminDelete(resource: string, id: number): Promise<void> {
  await adminRequest<{ message: string }>(`${resource}/${id}`, {
    method: "DELETE",
  });
}

export async function adminDuplicate<T>(resource: string, id: number): Promise<T> {
  return adminRequest<T>(`${resource}/${id}/duplicate`, {
    method: "POST",
  });
}

export async function adminRestore<T>(resource: string, id: number): Promise<T> {
  return adminRequest<T>(`${resource}/${id}/restore`, {
    method: "POST",
  });
}

export async function adminPreview(
  resource: string,
  id: number
): Promise<{ preview_url: string }> {
  return adminRequest<{ preview_url: string }>(`${resource}/${id}/preview`);
}

export async function adminReorder(
  resource: string,
  items: Array<{ id: number; sort_order: number; parent_id?: number | null }>,
): Promise<{ message: string }> {
  return adminRequest<{ message: string }>(`${resource}/reorder`, {
    method: "PUT",
    body: { items },
  });
}
