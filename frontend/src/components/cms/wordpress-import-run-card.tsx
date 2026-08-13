"use client";

import { OperationMetricCard, OperationStatusPill } from "@/components/cms/operation-console";
import {
  formatDate,
  formatMaybeNumber,
  metaBool,
  metaNumber,
  metaText,
  runMeta,
  statusLabel,
  statusTone,
} from "@/lib/wordpress-import-utils";

import type { WordPressImportRun } from "@/lib/cms-admin-types";

export function WordPressImportRunCard({ run }: { run: WordPressImportRun | null }) {
  if (!run) {
    return (
      <section className="operation-panel">
        <div className="operation-panel__header">
          <div>
            <p className="operation-panel__muted">Run terbaru</p>
            <h2>Belum ada import</h2>
          </div>
          <OperationStatusPill>Idle</OperationStatusPill>
        </div>
        <p className="operation-panel__muted">Mulai dari Analisis untuk membaca REST API tanpa menulis data.</p>
        <ol className="operation-mini-steps">
          <li><span>1</span><strong>Analisis sumber</strong></li>
          <li><span>2</span><strong>Simulasi dry run</strong></li>
          <li><span>3</span><strong>Import batch kecil</strong></li>
        </ol>
      </section>
    );
  }

  const meta = runMeta(run);
  const mediaSuccess = metaNumber(meta, "media_success");
  const mediaSkipped = metaNumber(meta, "media_skipped");
  const mediaFailed = metaNumber(meta, "media_failed");
  const warningCount = metaNumber(meta, "warning_count");
  const missedUrls = metaNumber(meta, "missed_in_scope_url_count");
  const runPage = metaNumber(meta, "page");
  const runLimit = metaNumber(meta, "limit");
  const runOnlyType = metaText(meta, "only_type") ?? "post";
  const runWithPages = metaBool(meta, "with_pages") ?? false;
  const hasMediaCounters = [mediaSuccess, mediaSkipped, mediaFailed, warningCount, missedUrls].some((value) => value !== null);

  return (
    <section className="operation-panel">
      <div className="operation-panel__header">
        <div>
          <p className="operation-panel__muted">Run terbaru</p>
          <h2>#{run.id} · {statusLabel(run.status)}</h2>
        </div>
        <OperationStatusPill tone={statusTone(run.status)}>{run.status}</OperationStatusPill>
      </div>
      <div className="operation-run-timeline">
        <div className="operation-run-timeline__row"><strong>Mulai</strong><span>{formatDate(run.started_at)}</span></div>
        <div className="operation-run-timeline__row"><strong>Selesai</strong><span>{formatDate(run.finished_at)}</span></div>
        <div className="operation-run-timeline__row"><strong>Sumber</strong><span>{run.source_path}</span></div>
        <div className="operation-run-timeline__row"><strong>Scope</strong><span>{runOnlyType === "post" && !runWithPages ? "Posts only" : `${runOnlyType}${runWithPages ? " + pages" : ""}`}</span></div>
        <div className="operation-run-timeline__row"><strong>Batch</strong><span>Page {formatMaybeNumber(runPage)} · Limit {formatMaybeNumber(runLimit)}</span></div>
      </div>
      {hasMediaCounters ? (
        <div className="operation-metric-grid mt-4">
          <OperationMetricCard label="Media OK" value={formatMaybeNumber(mediaSuccess)} tone="green" hint="File tersimpan" />
          <OperationMetricCard label="Media skip" value={formatMaybeNumber(mediaSkipped)} tone="amber" hint="Eksternal/non-image" />
          <OperationMetricCard label="Media gagal" value={formatMaybeNumber(mediaFailed)} tone={mediaFailed ? "red" : "neutral"} hint="Perlu retry/audit" />
          <OperationMetricCard label="Warning" value={formatMaybeNumber(warningCount)} tone={warningCount ? "amber" : "green"} hint={`Sisa URL: ${formatMaybeNumber(missedUrls)}`} />
        </div>
      ) : null}
      {run.error_message ? <div className="cms-alert cms-alert--danger mt-4">{run.error_message}</div> : null}
    </section>
  );
}
