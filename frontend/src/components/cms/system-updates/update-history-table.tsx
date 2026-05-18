import type { SystemUpdate } from "@/lib/cms-admin-types";

export function UpdateHistoryTable({ updates }: { updates: SystemUpdate[] }) {
  return (
    <div className="cms-card cms-table-wrapper">
      <table className="cms-table">
        <thead>
          <tr>
            <th>Versi</th>
            <th>Status</th>
            <th>Mulai</th>
            <th>Selesai</th>
          </tr>
        </thead>
        <tbody>
          {updates.map((update) => (
            <tr key={update.id}>
              <td>{update.version ?? "-"}</td>
              <td>{update.status}</td>
              <td>{update.started_at ?? "-"}</td>
              <td>{update.finished_at ?? "-"}</td>
            </tr>
          ))}
          {updates.length === 0 ? (
            <tr><td colSpan={4}>Belum ada riwayat update.</td></tr>
          ) : null}
        </tbody>
      </table>
    </div>
  );
}
