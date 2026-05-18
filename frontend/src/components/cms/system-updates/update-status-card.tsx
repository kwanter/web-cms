import type { SystemUpdate } from "@/lib/cms-admin-types";

const ACTIVE_STATUSES = new Set([
  "queued",
  "downloading",
  "verifying",
  "backing_up",
  "installing",
  "smoke_testing",
]);

export function isUpdateActive(update?: SystemUpdate | null): boolean {
  return Boolean(update && ACTIVE_STATUSES.has(update.status));
}

export function UpdateStatusCard({ update }: { update?: SystemUpdate | null }) {
  if (!update) {
    return <div className="cms-card"><p>Belum ada riwayat update.</p></div>;
  }

  const tone = update.status === "completed" ? "success" : update.status === "failed" ? "danger" : "info";

  return (
    <div className={`cms-card system-update-card system-update-card--${tone}`}>
      <div>
        <p className="cms-muted">Status terakhir</p>
        <h2>{update.version ?? "unknown"}</h2>
      </div>
      <span className="system-update-badge">{update.status}</span>
      {update.error ? <p className="system-update-error">{update.error}</p> : null}
    </div>
  );
}
