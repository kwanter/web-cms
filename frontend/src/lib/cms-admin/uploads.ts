import { adminFormRequest } from "./core";

import type {
  AdminMediaFile,
  AdminResourceResponse,
} from "@/lib/cms-admin-types";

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
