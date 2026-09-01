import {
  Activity,
  Clock,
  Database,
  HardDrive,
  Radio,
  Server,
  Wifi,
  WifiOff,
} from "lucide-react";

import StatusTile from "@/components/status-tile";
import { getBackendOrigin } from "@/lib/api-config";

/** Status is allowed an intentional 30-second ISR interval (below the public 60s default). */
export const revalidate = 30;


interface StatusResponse {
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

async function fetchStatus(): Promise<StatusResponse | null> {
  // Status is a separate token-authenticated endpoint (not a signed CMS read),
  // so it derives the backend origin and keeps its 30s ISR revalidation. The
  // deprecated NEXT_PUBLIC_BACKEND_URL fallback is removed per the URL contract.
  const token = process.env.STATUS_PAGE_TOKEN ?? "";

  try {
    const res = await fetch(`${getBackendOrigin()}/api/v1/status`, {
      headers: token ? { "X-Status-Token": token } : {},
      next: { revalidate: 30 },
    });
    if (!res.ok) return null;

    return res.json();
  } catch {
    return null;
  }
}

function formatRelative(iso: string | null): string {
  if (!iso) return "Tidak tersedia";

  const date = new Date(iso);
  const now = Date.now();
  const diffMs = now - date.getTime();
  const diffMin = Math.floor(diffMs / 60_000);
  const diffHr = Math.floor(diffMin / 60);
  const diffDay = Math.floor(diffHr / 24);

  if (diffMin < 1) return "Baru saja";
  if (diffMin < 60) return `${diffMin} menit lalu`;
  if (diffHr < 24) return `${diffHr} jam lalu`;
  if (diffDay < 30) return `${diffDay} hari lalu`;

  return date.toLocaleDateString("id-ID", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

export default async function StatusPage() {
  const data = await fetchStatus();

  if (!data) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16 text-center">
        <WifiOff className="mx-auto mb-4 h-12 w-12 text-site-muted" />
        <h1 className="mb-2 text-xl font-semibold text-site-text">
          Tidak dapat memuat status
        </h1>
        <p className="text-sm text-site-muted">
          Halaman status tidak tersedia saat ini. Hubungi pengelola situs.
        </p>
      </div>
    );
  }

  const { app, deploy, db, cache, queue, disk } = data;

  const dbStatus = db.status === "healthy" ? "healthy" : "unhealthy";
  const cacheStatus = cache.status === "healthy" ? "healthy" : "unhealthy";
  const diskStatus =
    disk.status === "healthy"
      ? "healthy"
      : disk.status === "unhealthy"
        ? "unhealthy"
        : "unknown";

  const queuePendingWarn = (queue.pending ?? 0) > 50;
  const queueStatus = queuePendingWarn ? "warn" : "healthy";

  return (
    <div className="mx-auto max-w-3xl px-4 py-10">
      <h1 className="mb-1 text-2xl font-bold text-site-text">
        Status Sistem
      </h1>
      <p className="mb-6 text-sm text-site-muted">
        {app.name} &middot; v{app.version} &middot;{" "}
        {app.environment === "production" ? "Produksi" : app.environment}
        {app.maintenance && (
          <span className="ml-2 rounded bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-800">
            Pemeliharaan
          </span>
        )}
      </p>

      <div className="grid gap-4 sm:grid-cols-2">
        <StatusTile
          title="Aplikasi"
          status={app.maintenance ? "warn" : "healthy"}
          icon={<Activity className="h-4 w-4" />}
        >
          <div>Versi {app.version}</div>
          <div>Lingkungan: {app.environment}</div>
        </StatusTile>

        <StatusTile
          title="Deploy terakhir"
          status={deploy.at ? "healthy" : "unknown"}
          icon={<Clock className="h-4 w-4" />}
        >
          <div>{formatRelative(deploy.at)}</div>
          {deploy.sha && (
            <div className="mt-1 font-mono text-xs text-site-muted">
              {deploy.sha}
            </div>
          )}
        </StatusTile>

        <StatusTile
          title="Basis data"
          status={dbStatus}
          icon={<Database className="h-4 w-4" />}
        >
          {db.error ? (
            <div className="text-red-600">{db.error}</div>
          ) : (
            <>
              <div>Driver: {db.driver}</div>
              <div>Latensi: {db.latency_ms} ms</div>
            </>
          )}
        </StatusTile>

        <StatusTile
          title="Cache"
          status={cacheStatus}
          icon={<Server className="h-4 w-4" />}
        >
          {cache.error ? (
            <div className="text-red-600">{cache.error}</div>
          ) : (
            <div>Driver: {cache.driver}</div>
          )}
        </StatusTile>

        <StatusTile
          title="Antrian"
          status={queueStatus}
          icon={<Radio className="h-4 w-4" />}
        >
          <div>Koneksi: {queue.connection}</div>
          <div>
            Tertunda: {queue.pending ?? "—"} | Gagal: {queue.failed}
          </div>
        </StatusTile>

        <StatusTile
          title="Diska"
          status={diskStatus}
          icon={<HardDrive className="h-4 w-4" />}
        >
          {disk.error ? (
            <div className="text-red-600">{disk.error}</div>
          ) : disk.percent_used !== undefined ? (
            <>
              <div>
                {disk.free_gb} GB kosong / {disk.total_gb} GB
              </div>
              <div className="mt-1 h-2 w-full overflow-hidden rounded bg-site-surface-muted">
                <div
                  className={`h-full rounded ${disk.percent_used >= 90 ? "bg-red-600" : disk.percent_used >= 80 ? "bg-amber-700" : "bg-accent-green"}`}
                  style={{ width: `${Math.min(disk.percent_used, 100)}%` }}
                />
              </div>
              <div className="mt-0.5 text-xs text-site-muted">
                {disk.percent_used}% terpakai
              </div>
            </>
          ) : (
            <div>Tidak tersedia</div>
          )}
        </StatusTile>
      </div>

      <div className="mt-8 flex items-center justify-center gap-2 text-xs text-site-muted">
        <Wifi className="h-3 w-3" />
        <span>Data diperbarui setiap 30 detik</span>
      </div>
    </div>
  );
}
