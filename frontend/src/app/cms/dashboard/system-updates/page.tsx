"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

import { UpdateHistoryTable } from "@/components/cms/system-updates/update-history-table";
import { UpdateProgressPanel } from "@/components/cms/system-updates/update-progress-panel";
import { isUpdateActive, UpdateStatusCard } from "@/components/cms/system-updates/update-status-card";
import {
  checkSystemUpdate,
  installSystemUpdate,
  listSystemUpdates,
  rollbackSystemUpdate,
} from "@/lib/cms-admin-client";
import { appVersion, gitSha } from "@/lib/version";

import type { SystemUpdate, SystemUpdateCheckResponse, SystemUpdateIndexResponse } from "@/lib/cms-admin-types";

export default function SystemUpdatesPage() {
  const [index, setIndex] = useState<SystemUpdateIndexResponse | null>(null);
  const [check, setCheck] = useState<SystemUpdateCheckResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [action, setAction] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reconnecting, setReconnecting] = useState(false);

  const latestUpdate = useMemo<SystemUpdate | null>(() => index?.data?.[0] ?? null, [index]);
  const active = isUpdateActive(latestUpdate);

  const refresh = useCallback(async () => {
    try {
      const data = await listSystemUpdates();
      setIndex(data);
      setReconnecting(false);
    } catch (err) {
      if (active) setReconnecting(true);
      else setError(err instanceof Error ? err.message : "Gagal memuat update.");
    } finally {
      setLoading(false);
    }
  }, [active]);

  useEffect(() => { void refresh(); }, [refresh]);

  useEffect(() => {
    if (!active) return;
    const id = window.setInterval(() => { void refresh(); }, 3000);
    return () => window.clearInterval(id);
  }, [active, refresh]);

  async function runAction(name: string, fn: () => Promise<unknown>) {
    setAction(name);
    setError(null);
    try {
      await fn();
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Aksi gagal.");
    } finally {
      setAction(null);
    }
  }

  if (loading) return <div className="cms-page"><p>Memuat update...</p></div>;

  return (
    <div className="cms-page system-updates-page">
      <div className="cms-page__header">
        <div>
          <p className="cms-muted">System updater</p>
          <h1>Update Sistem</h1>
          <p>Frontend: {appVersion} ({gitSha}) · Backend: {index?.current_version ?? "unknown"}</p>
        </div>
        <div className="cms-actions">
          <button type="button" className="cms-button" disabled={!!action} onClick={() => runAction("check", async () => setCheck(await checkSystemUpdate()))}>
            {action === "check" ? "Mengecek..." : "Cek Update"}
          </button>
          <button type="button" className="cms-button cms-button--primary" disabled={!!action || !index?.enabled} onClick={() => runAction("install", installSystemUpdate)}>
            {action === "install" ? "Mengantre..." : "Install"}
          </button>
          <button type="button" className="cms-button cms-button--danger" disabled={!!action || !index?.enabled} onClick={() => runAction("rollback", rollbackSystemUpdate)}>
            Rollback
          </button>
        </div>
      </div>

      {!index?.enabled ? <div className="cms-alert cms-alert--warning">Updater disabled. Set UPDATER_ENABLED=true di cPanel.</div> : null}
      {index?.driver === "cpanel" && !index.frontend_restart_command_configured ? (
        <div className="cms-alert cms-alert--warning">
          Mode cPanel aktif. Setelah update, frontend mungkin perlu restart manual dari menu Node.js App cPanel.
        </div>
      ) : null}
      {latestUpdate?.manifest?.["frontend_restart_required"] ? (
        <div className="cms-alert cms-alert--warning">Frontend restart required. Restart Node.js App dari cPanel.</div>
      ) : null}
      {error ? <div className="cms-alert cms-alert--danger">{error}</div> : null}
      {check ? <div className="cms-alert cms-alert--info">Latest: {check.latest.version}. {check.update_available ? "Update tersedia." : "Sudah terbaru."}</div> : null}

      <UpdateStatusCard update={latestUpdate} />
      <UpdateProgressPanel update={latestUpdate} reconnecting={reconnecting} />
      <UpdateHistoryTable updates={index?.data ?? []} />
    </div>
  );
}
