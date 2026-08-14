import { adminRequest } from "./core";

import type {
  WordPressAnalyzeResponse,
  WordPressImportRequest,
  WordPressImportRun,
  WordPressImportStatusResponse,
  WordPressMediaImportRequest,
  WordPressMediaImportResponse,
} from "@/lib/cms-admin-types";

// ── WordPress Import ────────────────────────────────────────

export async function getWordPressImportStatus(): Promise<WordPressImportStatusResponse> {
  return adminRequest<WordPressImportStatusResponse>('admin/wordpress-import/status');
}

export async function analyzeWordPressImport(
  payload: WordPressImportRequest,
): Promise<WordPressAnalyzeResponse> {
  return adminRequest<WordPressAnalyzeResponse>('admin/wordpress-import/analyze', {
    method: 'POST',
    body: payload,
    // Analyze pages the remote WP REST site server-side; 30s is not enough.
    timeoutMs: 120_000,
  });
}

export async function dryRunWordPressImport(
  payload: WordPressImportRequest,
): Promise<{ data: WordPressImportRun }> {
  return adminRequest<{ data: WordPressImportRun }>('admin/wordpress-import/dry-run', {
    method: 'POST',
    body: payload,
    // Dry-run walks remote WP posts like a real import; 30s is not enough.
    timeoutMs: 120_000,
  });
}

export async function runWordPressImport(
  payload: WordPressImportRequest,
): Promise<{ data: WordPressImportRun; message?: string }> {
  return adminRequest<{ data: WordPressImportRun; message?: string }>('admin/wordpress-import/import', {
    method: 'POST',
    body: payload,
    // Full migration can move thousands of posts/media; allow 5 minutes.
    timeoutMs: 300_000,
  });
}

export async function dispatchWordPressMediaImport(
  payload: WordPressMediaImportRequest,
): Promise<WordPressMediaImportResponse> {
  return adminRequest<WordPressMediaImportResponse>('admin/wordpress-import/import-media', {
    method: 'POST',
    body: payload,
  });
}

export async function getWordPressImportRun(id: number): Promise<{ data: WordPressImportRun; mapping_count: number }> {
  return adminRequest<{ data: WordPressImportRun; mapping_count: number }>(`admin/wordpress-import/runs/${id}`);
}
