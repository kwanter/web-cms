import { getBackendOrigin } from "@/lib/api-config";

export interface StatusResponse {
  app: {
    name: string;
    version: string;
    environment: string;
    maintenance: boolean;
  };
  deploy: {
    at: string | null;
    sha: string | null;
    by: string | null;
  };
  db: {
    status: string;
    latency_ms?: number;
    driver?: string;
    error?: string;
  };
  cache: {
    status: string;
    driver?: string;
    error?: string;
  };
  queue: {
    connection: string;
    pending: number | null;
    failed: number;
  };
  disk: {
    status: string;
    path?: string;
    free_gb?: number;
    total_gb?: number;
    percent_used?: number;
    error?: string;
  };
}

export type StatusFetchResult =
  | { state: "ok"; data: StatusResponse }
  | { state: "unreachable" }
  | { state: "error"; status: number };

/**
 * Status is a separate token-authenticated endpoint (not a signed CMS read),
 * so it derives the backend origin directly and keeps its 30s ISR window.
 * Network failure, HTTP failure, and malformed payloads are classified
 * separately so ops can tell a dead host from a misbehaving backend.
 */
export async function fetchStatusState(): Promise<StatusFetchResult> {
  const token = process.env.STATUS_PAGE_TOKEN ?? "";

  let res: Response;
  try {
    res = await fetch(`${getBackendOrigin()}/api/v1/status`, {
      headers: token ? { "X-Status-Token": token } : {},
      next: { revalidate: 30 },
    });
  } catch {
    return { state: "unreachable" };
  }

  if (!res.ok) return { state: "error", status: res.status };

  try {
    return { state: "ok", data: (await res.json()) as StatusResponse };
  } catch {
    return { state: "error", status: res.status };
  }
}
