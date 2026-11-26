import { getBackendOrigin } from "@/lib/api-config";

export interface RawStatusResponse {
  app: {
    name: string;
    version: string;
    environment: string;
    maintenance: boolean;
  };
  deploy: {
    at: string | null;
    sha?: string | null;
    by?: string | null;
  };
  db: {
    status: string;
  };
  cache: {
    status: string;
  };
  queue: {
    pending?: number | null;
    failed?: number | null;
  };
  disk: {
    status: string;
  };
}

export interface PublicStatusSummary {
  app: {
    name: string;
    version: string;
    maintenance: boolean;
  };
  deploy: {
    at: string | null;
  };
  db: {
    status: "healthy" | "unhealthy";
  };
  cache: {
    status: "healthy" | "unhealthy";
  };
  queue: {
    status: "healthy" | "warn";
  };
  disk: {
    status: "healthy" | "unhealthy" | "unknown";
  };
}

export type StatusFetchResult =
  | { state: "ok"; data: PublicStatusSummary }
  | { state: "unreachable" }
  | { state: "error"; status: number };

function sanitizeStatusPayload(raw: RawStatusResponse): PublicStatusSummary {
  const queuePendingWarn = (raw.queue?.pending ?? 0) > 50 || (raw.queue?.failed ?? 0) > 0;
  const diskStatus =
    raw.disk?.status === "healthy"
      ? "healthy"
      : raw.disk?.status === "unhealthy"
        ? "unhealthy"
        : "unknown";

  return {
    app: {
      name: raw.app?.name ?? "CMS",
      version: raw.app?.version ?? "",
      maintenance: Boolean(raw.app?.maintenance),
    },
    deploy: {
      at: raw.deploy?.at ?? null,
    },
    db: {
      status: raw.db?.status === "healthy" ? "healthy" : "unhealthy",
    },
    cache: {
      status: raw.cache?.status === "healthy" ? "healthy" : "unhealthy",
    },
    queue: {
      status: queuePendingWarn ? "warn" : "healthy",
    },
    disk: {
      status: diskStatus,
    },
  };
}

/**
 * Status is a separate token-authenticated endpoint (not a signed CMS read),
 * so it derives the backend origin directly and keeps its 30s ISR window.
 * Only coarse availability fields are retained for public rendering; internal
 * topology, deploy SHAs, and raw error strings are stripped here.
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
    const raw = (await res.json()) as RawStatusResponse;
    return { state: "ok", data: sanitizeStatusPayload(raw) };
  } catch {
    return { state: "error", status: res.status };
  }
}
