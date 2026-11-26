import {
  Activity,
  Clock,
  Database,
  HardDrive,
  Radio,
  Server,
  ServerCrash,
  Wifi,
  WifiOff,
} from "lucide-react";

import { StatusAutoRefresh } from "@/components/status-auto-refresh";
import StatusTile from "@/components/status-tile";
import { fetchStatusState } from "@/lib/status-fetch";

/** Status is allowed an intentional 30-second ISR interval (below the public 60s default). */
export const revalidate = 30;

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
  const result = await fetchStatusState();

  if (result.state !== "ok") {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16 text-center">
        {result.state === "unreachable" ? (
          <WifiOff className="mx-auto mb-4 h-12 w-12 text-site-muted" />
        ) : (
          <ServerCrash className="mx-auto mb-4 h-12 w-12 text-site-muted" />
        )}
        <h1 className="mb-2 text-xl font-semibold text-site-text">
          Tidak dapat memuat status
        </h1>
        <p className="text-sm text-site-muted">
          {result.state === "unreachable"
            ? "Layanan status tidak dapat dihubungi. Hubungi pengelola situs."
            : `Server status merespons dengan galat (HTTP ${result.status}). Hubungi pengelola situs.`}
        </p>
      </div>
    );
  }

  const { app, deploy, db, cache, queue, disk } = result.data;

  return (
    <div className="mx-auto max-w-3xl px-4 py-10">
      <h1 className="mb-1 text-2xl font-bold text-site-text">
        Status Sistem
      </h1>
      <p className="mb-6 text-sm text-site-muted">
        {app.name}
        {app.version ? ` v${app.version}` : ""}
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
          <div>{app.maintenance ? "Mode pemeliharaan aktif" : "Operasional normal"}</div>
          {app.version && <div>Versi {app.version}</div>}
        </StatusTile>

        <StatusTile
          title="Deploy terakhir"
          status={deploy.at ? "healthy" : "unknown"}
          icon={<Clock className="h-4 w-4" />}
        >
          <div>{formatRelative(deploy.at)}</div>
        </StatusTile>

        <StatusTile
          title="Basis data"
          status={db.status}
          icon={<Database className="h-4 w-4" />}
        >
          {db.status === "healthy" ? (
            <div>Layanan aktif</div>
          ) : (
            <div className="text-red-600">Pemeriksaan layanan gagal</div>
          )}
        </StatusTile>

        <StatusTile
          title="Cache"
          status={cache.status}
          icon={<Server className="h-4 w-4" />}
        >
          {cache.status === "healthy" ? (
            <div>Layanan aktif</div>
          ) : (
            <div className="text-red-600">Pemeriksaan layanan gagal</div>
          )}
        </StatusTile>

        <StatusTile
          title="Antrian"
          status={queue.status}
          icon={<Radio className="h-4 w-4" />}
        >
          <div>
            {queue.status === "healthy" ? "Layanan aktif" : "Antrian memerlukan perhatian"}
          </div>
        </StatusTile>

        <StatusTile
          title="Diska"
          status={disk.status}
          icon={<HardDrive className="h-4 w-4" />}
        >
          {disk.status === "healthy" ? (
            <div>Kapasitas normal</div>
          ) : disk.status === "unhealthy" ? (
            <div className="text-red-600">Kapasitas kritis atau pemeriksaan gagal</div>
          ) : (
            <div>Tidak tersedia</div>
          )}
        </StatusTile>
      </div>

      <div className="mt-8 flex items-center justify-center gap-2 text-xs text-site-muted">
        <Wifi className="h-3 w-3" />
        <span>Data diperbarui setiap 30 detik</span>
      </div>
      <StatusAutoRefresh />
    </div>
  );
}
