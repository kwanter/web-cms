"use client";

import { OperationStatusPill } from "@/components/cms/operation-console";
import { formatDate, formatMaybeNumber, metaNumber, runMeta, statusLabel, statusTone } from "@/lib/wordpress-import-utils";

import type { WordPressImportRun } from "@/lib/cms-admin-types";

export function WordPressImportRunHistory({ runs }: { runs: WordPressImportRun[] }) {
  return (
    <section className="operation-panel">
      <div className="operation-panel__header"><h2>Riwayat import</h2></div>
      <div className="overflow-x-auto">
        <table className="operation-table">
          <thead><tr><th>ID</th><th>Status</th><th>Imported</th><th>Skipped</th><th>Failed</th><th>Media OK</th><th>Media gagal</th><th>Selesai</th></tr></thead>
          <tbody>
            {runs.map((run) => (
              <tr key={run.id}>
                <td>#{run.id}</td>
                <td><OperationStatusPill tone={statusTone(run.status)}>{statusLabel(run.status)}</OperationStatusPill></td>
                <td>{run.imported_count}</td>
                <td>{run.skipped_count}</td>
                <td>{run.failed_count}</td>
                <td>{formatMaybeNumber(metaNumber(runMeta(run), "media_success"))}</td>
                <td>{formatMaybeNumber(metaNumber(runMeta(run), "media_failed"))}</td>
                <td>{formatDate(run.finished_at)}</td>
              </tr>
            ))}
            {runs.length === 0 ? (
              <tr>
                <td colSpan={8}>
                  <div className="operation-empty-state">
                    <strong>Belum ada riwayat import.</strong>
                    <span>Jalankan Analisis atau Dry Run untuk mulai mencatat run.</span>
                  </div>
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
    </section>
  );
}
