"use client";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatDateTime, SIPP_RUN_STATUS_LABEL } from "@/lib/sipp-utils";

import type { AdminIntegrationRun } from "@/lib/cms-admin-types";

export interface SyncStatusCardProps {
  /** Latest integration run; null when the integration has never synced. */
  run: AdminIntegrationRun | null;
  /** Card heading, e.g. "Status Sinkronisasi RSS". */
  title: string;
  /** Summary next to the status badge, e.g. "12 item tersimpan". */
  summary: string;
  syncing: boolean;
  onSync: () => void;
  /**
   * Badge variant for any other run state (`running` / never-synced).
   * RSS keeps "secondary"; YouTube uses "outline".
   */
  fallbackVariant?: "secondary" | "outline";
}

export function SyncStatusCard({
  run,
  title,
  summary,
  syncing,
  onSync,
  fallbackVariant = "secondary",
}: SyncStatusCardProps) {
  const statusVariant =
    run?.status === "success"
      ? "default"
      : run?.status === "failed"
        ? "destructive"
        : run?.status === "partial"
          ? "secondary"
          : fallbackVariant;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">{title}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="flex items-center gap-3">
          <Badge variant={statusVariant}>
            {run ? SIPP_RUN_STATUS_LABEL[run.status] : "Belum pernah"}
          </Badge>
          <span className="text-sm text-muted-foreground">{summary}</span>
        </div>
        {run?.error_message && (
          <p className="text-sm text-destructive">{run.error_message}</p>
        )}
        {run?.finished_at && (
          <p className="text-xs text-muted-foreground">
            Terakhir: {formatDateTime(run.finished_at)}
          </p>
        )}
        <Button onClick={onSync} disabled={syncing}>
          {syncing ? "Menyinkronkan..." : "Sinkronisasi Sekarang"}
        </Button>
      </CardContent>
    </Card>
  );
}
