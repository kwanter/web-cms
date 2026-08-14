import { adminRequest } from "./core";

import type { AdminAuditLog, AdminPaginatedResponse } from "@/lib/cms-admin-types";

export async function listAuditLogs(
  filters?: Record<string, string | number | undefined>,
  signal?: AbortSignal,
): Promise<AdminPaginatedResponse<AdminAuditLog>> {
  return adminRequest<AdminPaginatedResponse<AdminAuditLog>>("admin/audit-logs", {
    searchParams: filters,
    signal,
  });
}
