import type { SystemUpdate } from "@/lib/cms-admin-types";

export function UpdateProgressPanel({ update, reconnecting }: { update?: SystemUpdate | null; reconnecting: boolean }) {
  if (reconnecting) {
    return <div className="cms-alert cms-alert--info">Restarting frontend... reconnecting.</div>;
  }

  if (!update?.logs?.length) {
    return <div className="cms-card"><p>Log update akan tampil di sini.</p></div>;
  }

  return (
    <div className="cms-card system-update-log">
      {update.logs.map((log, index) => (
        <div key={`${log.at}-${index}`} className="system-update-log__row">
          <time>{log.at}</time>
          <span>{log.message}</span>
        </div>
      ))}
    </div>
  );
}
