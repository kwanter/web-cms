import { OperationStatusPill } from "@/components/cms/operation-console";

import type { SystemUpdate } from "@/lib/cms-admin-types";

export function UpdateProgressPanel({ update, reconnecting }: { update?: SystemUpdate | null; reconnecting: boolean }) {
  if (reconnecting) {
    return (
      <section className="operation-panel">
        <div className="operation-panel__header">
          <div>
            <p className="operation-panel__muted">Reconnect</p>
            <h2>Restarting frontend...</h2>
          </div>
          <OperationStatusPill tone="amber">Polling</OperationStatusPill>
        </div>
        <p className="operation-panel__muted">Browser sedang mencoba tersambung ulang ke aplikasi.</p>
      </section>
    );
  }

  if (!update?.logs?.length) {
    return (
      <section className="operation-panel">
        <div className="operation-panel__header">
          <div>
            <p className="operation-panel__muted">Progress log</p>
            <h2>Belum ada log</h2>
          </div>
          <OperationStatusPill>Waiting</OperationStatusPill>
        </div>
        <p className="operation-panel__muted">Log update akan muncul setelah install/rollback berjalan.</p>
      </section>
    );
  }

  return (
    <section className="operation-panel">
      <div className="operation-panel__header">
        <div>
          <p className="operation-panel__muted">Progress log</p>
          <h2>{update.logs.length} event</h2>
        </div>
        <OperationStatusPill tone="blue">Live history</OperationStatusPill>
      </div>
      <div className="operation-run-timeline">
        {update.logs.map((log, index) => (
          <div key={`${log.at}-${index}`} className="operation-run-timeline__row">
            <strong>{log.at}</strong>
            <span>{log.message}</span>
          </div>
        ))}
      </div>
    </section>
  );
}
