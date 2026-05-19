import { OperationMetricCard, OperationStatusPill } from "@/components/cms/operation-console";

import type { SystemUpdate } from "@/lib/cms-admin-types";

const ACTIVE_STATUSES = new Set(["queued", "downloading", "verifying", "backing_up", "installing", "smoke_testing"]);

export function isUpdateActive(update?: SystemUpdate | null): boolean {
  return Boolean(update && ACTIVE_STATUSES.has(update.status));
}

function statusTone(status: string | undefined): "green" | "amber" | "red" | "blue" | "neutral" {
  if (status === "completed") return "green";
  if (status === "failed" || status === "rolled_back") return "red";
  if (status && ACTIVE_STATUSES.has(status)) return "amber";
  if (status) return "blue";
  return "neutral";
}

export function UpdateStatusCard({ update }: { update?: SystemUpdate | null }) {
  if (!update) {
    return (
      <section className="operation-panel">
        <div className="operation-panel__header">
          <div>
            <p className="operation-panel__muted">Status terakhir</p>
            <h2>Belum ada riwayat update</h2>
          </div>
          <OperationStatusPill>Idle</OperationStatusPill>
        </div>
        <p className="operation-panel__muted">Klik Cek Update untuk mulai release workflow.</p>
      </section>
    );
  }

  return (
    <section className="operation-panel">
      <div className="operation-panel__header">
        <div>
          <p className="operation-panel__muted">Status terakhir</p>
          <h2>{update.version ?? "unknown"}</h2>
        </div>
        <OperationStatusPill tone={statusTone(update.status)}>{update.status}</OperationStatusPill>
      </div>
      <div className="operation-metric-grid">
        <OperationMetricCard label="From" value={update.from_version ?? "-"} hint="Versi awal" />
        <OperationMetricCard label="Git SHA" value={update.git_sha ?? "-"} tone="blue" hint="Artefak release" />
        <OperationMetricCard label="Backup" value={update.backup_path ? "Ada" : "-"} tone={update.backup_path ? "green" : "neutral"} hint={update.backup_path ?? "Belum tersedia"} />
        <OperationMetricCard label="Checksum" value={update.checksum ? "Verified" : "-"} tone={update.checksum ? "green" : "neutral"} hint={update.checksum ?? "Belum tersedia"} />
      </div>
      {update.error ? <div className="cms-alert cms-alert--danger mt-4">{update.error}</div> : null}
    </section>
  );
}
