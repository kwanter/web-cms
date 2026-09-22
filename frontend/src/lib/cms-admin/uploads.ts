import { adminFormRequest } from "./core";

import type { AdminMediaFile, AdminResourceResponse } from "@/lib/cms-admin-types";

// ── Image upload helper ─────────────────────────────────────────
// Backend wraps the response in MediaFileResource (`{ data: ... }`).
export async function adminUploadImage(
  file: File,
): Promise<AdminResourceResponse<AdminMediaFile>> {
  const formData = new FormData();
  formData.append("file", file);

  return adminFormRequest<AdminResourceResponse<AdminMediaFile>>(
    "admin/uploads/image",
    { formData },
  );
}

// ── Document/attachment upload helper ──────────────────────────
// uploads/attachment returns a flat payload (`{ data: { url, name,
// size, mime_type } }`) — no MediaFileResource wrapper.
export type AdminUploadAttachment = {
  url: string;
  name: string;
  size: number;
  mime_type: string;
};

export async function adminUploadAttachment(file: File): Promise<AdminUploadAttachment> {
  const formData = new FormData();
  formData.append("file", file);

  const response = await adminFormRequest<{ data: AdminUploadAttachment }>(
    "admin/uploads/attachment",
    { formData },
  );

  return response.data;
}
