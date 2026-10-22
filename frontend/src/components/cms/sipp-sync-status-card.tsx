"use client";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  formatDate,
  formatDateTime,
  SIPP_RUN_STATUS_LABEL,
} from "@/lib/sipp-utils";

import type { AdminIntegrationRun, AdminSippPingResponse } from "@/lib/cms-admin-types";

export interface SyncStatusCardProps {
  run: AdminIntegrationRun | null;
  syncing: boolean;
  lockMessage: string | null;
  onSyncRolling: () => void;
  onSyncDate: () => void;
  onPing?: () => void;
  pinging?: boolean;
  pingResult?: AdminSippPingResponse | null;
}

export function SyncStatusCard({
  run,
  syncing,
  lockMessage,
  onSyncRolling,
  onSyncDate,
  onPing,
  pinging = false,
  pingResult = null,
}: SyncStatusCardProps) {
  const statusVariant =
    run?.status === "success"
      ? "default"
      : run?.status === "failed"
        ? "destructive"
        : run?.status === "partial"
          ? "secondary"
          : "outline";

  const statusBadgeClass =
    run?.status === "partial"
      ? "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/40"
      : undefined;

  const meta = run?.meta;
  const failedDates = meta?.failed_dates ?? [];
  const warnings = meta?.warnings ?? [];

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Status Sinkronisasi SIPP</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {lockMessage && (
          <div className="rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-sm text-amber-800 dark:text-amber-200">
            {lockMessage}
          </div>
        )}

        <div className="flex flex-wrap items-center gap-3">
          <Badge variant={statusVariant} className={statusBadgeClass}>
            {run ? SIPP_RUN_STATUS_LABEL[run.status] : "Belum pernah"}
          </Badge>
          {run?.items_synced != null && (
            <span className="text-sm text-muted-foreground">
              {run.items_synced} jadwal disinkronkan
            </span>
          )}
          {meta?.rows_deactivated != null && meta.rows_deactivated > 0 && (
            <span className="text-sm text-muted-foreground">
              {meta.rows_deactivated} jadwal dikeluarkan
            </span>
          )}
        </div>

        {run?.status === "running" && (
          <p className="text-sm text-muted-foreground">
            Sinkronisasi sedang berjalan...
          </p>
        )}

        {onPing && (
          <div className="space-y-2 border-t pt-3">
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={onPing}
                disabled={pinging}
              >
                {pinging ? "Memeriksa..." : "Cek Jangkauan Hosting"}
              </Button>
              {pinging && (
                <span className="text-sm text-muted-foreground">
                  Memeriksa jangkauan ke SIPP web...
                </span>
              )}
            </div>

            {pingResult && (
              <div
                className={`rounded-md border px-3 py-2 text-sm space-y-1 ${
                  pingResult.reachable
                    ? "border-green-500/40 bg-green-500/10"
                    : "border-destructive/40 bg-destructive/10"
                }`}
              >
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant={pingResult.reachable ? "default" : "destructive"}>
                    {pingResult.reachable ? "Dapat dijangkau" : "Tidak dapat dijangkau"}
                  </Badge>
                  <span className="text-muted-foreground">
                    {pingResult.host}
                    {pingResult.resolved_ips.length > 0
                      ? ` → ${pingResult.resolved_ips.join(", ")}`
                      : ""}
                  </span>
                </div>
                {pingResult.private_ip && (
                  <p className="text-amber-700 dark:text-amber-300">
                    Host mengarah ke alamat privat — tidak dapat dijangkau dari hosting publik.
                  </p>
                )}
                <p>{pingResult.message}</p>
                <p className="text-muted-foreground">
                  API key:{" "}
                  {pingResult.key.configured
                    ? pingResult.key.valid === true
                      ? "dikonfigurasi & diterima"
                      : pingResult.key.valid === false
                        ? "dikonfigurasi tetapi ditolak"
                        : "belum diuji"
                    : "belum diisi"}
                  {pingResult.rate_limit_per_minute != null &&
                    ` · batas ${pingResult.rate_limit_per_minute}/menit`}
                </p>
              </div>
            )}
          </div>
        )}

        {run?.error_message && (
          <p className="text-sm text-destructive">{run.error_message}</p>
        )}

        {failedDates.length > 0 && (
          <div className="space-y-1">
            <p className="text-sm font-medium">Tanggal gagal:</p>
            <ul className="space-y-1 text-sm text-muted-foreground">
              {failedDates.map((f) => (
                <li key={f.date}>
                  <span className="font-medium text-foreground">
                    {formatDate(f.date)}
                  </span>
                  {" — "}
                  {f.message}
                </li>
              ))}
            </ul>
          </div>
        )}

        {warnings.length > 0 && (
          <div className="space-y-1">
            <p className="text-sm font-medium">Peringatan:</p>
            <ul className="list-disc space-y-1 pl-4 text-sm text-muted-foreground">
              {warnings.map((w, i) => (
                <li key={i}>{w}</li>
              ))}
            </ul>
          </div>
        )}

        {run?.finished_at && (
          <p className="text-xs text-muted-foreground">
            Terakhir: {formatDateTime(run.finished_at)}
          </p>
        )}

        <div className="flex flex-wrap gap-2 pt-1">
          <Button onClick={onSyncRolling} disabled={syncing}>
            {syncing ? "Menyinkronkan..." : "Sinkronisasi Rolling Window"}
          </Button>
          <Button variant="outline" onClick={onSyncDate} disabled={syncing}>
            Sinkronisasi Tanggal Terpilih
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

export { SyncStatusCard as SippSyncStatusCard };
