import { adminRequest } from "./core";

import type {
  SystemUpdate,
  SystemUpdateCheckResponse,
  SystemUpdateIndexResponse,
} from "@/lib/cms-admin-types";

// ── System Updates ──────────────────────────────────────────

export async function listSystemUpdates(): Promise<SystemUpdateIndexResponse> {
  return adminRequest<SystemUpdateIndexResponse>('admin/system-updates');
}

export async function checkSystemUpdate(): Promise<SystemUpdateCheckResponse> {
  return adminRequest<SystemUpdateCheckResponse>('admin/system-updates/check', { method: 'POST' });
}

export async function installSystemUpdate(version?: string): Promise<{ message: string; data: SystemUpdate }> {
  return adminRequest<{ message: string; data: SystemUpdate }>('admin/system-updates/install', {
    method: 'POST',
    body: version ? { version } : {},
  });
}

export async function rollbackSystemUpdate(version?: string): Promise<{ message: string; data: SystemUpdate }> {
  return adminRequest<{ message: string; data: SystemUpdate }>('admin/system-updates/rollback', {
    method: 'POST',
    body: version ? { version } : {},
    timeoutMs: 120_000,
  });
}
