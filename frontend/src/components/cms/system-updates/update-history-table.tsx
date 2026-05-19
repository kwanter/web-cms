import { OperationStatusPill } from "@/components/cms/operation-console";

import type { SystemUpdate } from "@/lib/cms-admin-types";

function statusTone(status: string): "green" | "amber" | "red" | "blue" | "neutral" {
  if (status === "completed") return "green";
  if (status === "failed" || status === "rolled_back") return "red";
  if (["queued", "downloading", "verifying", "backing_up", "installing", "smoke_testing"].includes(status)) return "amber";
  return "blue";
}

function shortDate(value: string | null) {
  if (!value) return "-";
  return new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeStyle: "short" }).format(new Date(value));
}

export function UpdateHistoryTable({ updates }: { updates: SystemUpdate[] }) {
  return (
    <section className="operation-panel">
      <div className="operation-panel__header">
        <div>
          <p className="operation-panel__muted">Riwayat</p>
          <h2>Update history</h2>
        </div>
        <OperationStatusPill>{updates.length} run</OperationStatusPill>
      </div>
      <div className="overflow-x-auto">
        <table className="cms-table">
          <thead>
            <tr><th>Versi</th><th>Status</th><th>Mulai</th><th>Selesai</th></tr>
          </thead>
          <tbody>
            {updates.map((update) => (
              <tr key={update.id}>
                <td>{update.version ?? "-"}</td>
                <td><OperationStatusPill tone={statusTone(update.status)}>{update.status}</OperationStatusPill></td>
                <td>{shortDate(update.started_at)}</td>
                <td>{shortDate(update.finished_at)}</td>
              </tr>
            ))}
            {updates.length === 0 ? <tr><td colSpan={4}>Belum ada riwayat update.</td></tr> : null}
          </tbody>
        </table>
      </div>
    </section>
  );
}
