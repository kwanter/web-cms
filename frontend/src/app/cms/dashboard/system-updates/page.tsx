"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

import {
  OperationHero,
  OperationActionBar,
  OperationButton,
  OperationDangerZone,
  OperationMetricCard,
  OperationRiskCard,
  OperationStatusPill,
  OperationStep,
} from "@/components/cms/operation-console";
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

import type { SystemUpdate, SystemUpdateAutoCheck, SystemUpdateCheckResponse, SystemUpdateIndexResponse } from "@/lib/cms-admin-types";

function updateTone(status: string | undefined): "green" | "amber" | "red" | "blue" | "neutral" {
  if (status === "completed") return "green";
  if (status === "failed" || status === "rolled_back") return "red";
  if (status) return "amber";
  return "neutral";
}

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

  if (loading) return <div className="cms-page operation-page"><p>Memuat update...</p></div>;

  return (
    <div className="cms-page operation-page system-updates-page">
      <OperationHero
        eyebrow="Release management"
        title="Update Sistem"
        description="Cek, install, dan rollback release dengan mode cPanel-safe. Semua aksi tetap memakai API updater yang sudah ada."
        tone="green"
        meta={(
          <>
            <OperationStatusPill tone="blue">Frontend: {appVersion} ({gitSha})</OperationStatusPill>
            <OperationStatusPill>Backend: {index?.current_version ?? "unknown"}</OperationStatusPill>
            <OperationStatusPill tone="amber">Driver: {index?.driver ?? "unknown"}</OperationStatusPill>
            <OperationStatusPill tone={index?.enabled ? "green" : "red"}>{index?.enabled ? "Enabled" : "Disabled"}</OperationStatusPill>
          </>
        )}
        actions={(
          <OperationActionBar hint={index?.enabled ? "Cek update dulu sebelum install rilis." : "Updater disabled. Aktifkan UPDATER_ENABLED=true di cPanel."}>
            <OperationButton tone="blue" isLoading={action === "check"} disabled={!!action} onClick={() => runAction("check", async () => setCheck(await checkSystemUpdate()))}>
              Cek update
            </OperationButton>
            <OperationButton tone="green" isLoading={action === "install"} disabled={!!action || !index?.enabled} onClick={() => runAction("install", installSystemUpdate)}>
              Install rilis
            </OperationButton>
          </OperationActionBar>
        )}
      />

      <div className="operation-metric-grid">
        <OperationMetricCard label="Status terakhir" value={latestUpdate?.status ?? "Idle"} tone={updateTone(latestUpdate?.status)} hint={latestUpdate ? `Run #${latestUpdate.id}` : "Belum ada update"} />
        <OperationMetricCard label="Target versi" value={latestUpdate?.version ?? check?.latest.version ?? "-"} tone="blue" hint={check?.update_available ? "Update tersedia" : "Cek update untuk refresh"} />
        <OperationMetricCard label="Current backend" value={index?.current_version ?? "unknown"} hint="Dari API backend" />
        <OperationMetricCard label="Restart frontend" value={index?.frontend_restart_command_configured ? "Otomatis" : "Manual"} tone={index?.frontend_restart_command_configured ? "green" : "amber"} hint="cPanel Node.js App" />
      </div>

      {index?.auto_check ? <AutoCheckBanner autoCheck={index.auto_check} currentVersion={index.current_version ?? "?"} /> : null}

      <div className="operation-stepper">
        <OperationStep index={1} title="Check" description="Ambil versi rilis terbaru dan bandingkan dengan current." tone="blue" />
        <OperationStep index={2} title="Install" description="Download, verify, backup, apply, smoke test." tone="green" />
        <OperationStep index={3} title="Restart" description="Jika perlu, restart Node.js App dari cPanel." tone="amber" />
        <OperationStep index={4} title="Rollback" description="Gunakan hanya jika rilis bermasalah." tone="red" />
      </div>

      {check ? (
        <section className="operation-panel">
          <div className="operation-panel__header">
            <div>
              <p className="operation-panel__muted">Hasil cek update</p>
              <h2>{check.update_available ? "Update tersedia" : "Sudah terbaru"}</h2>
            </div>
            <OperationStatusPill tone={check.update_available ? "green" : "neutral"}>{check.latest.version}</OperationStatusPill>
          </div>
          <p className="operation-panel__muted">
            Current: {check.current_version}. Latest: {check.latest.version}. {check.latest.release_url ? "Release URL tersedia." : "Release URL tidak tersedia."}
          </p>
          {check.latest.body ? <ReleaseNotesPanel body={check.latest.body} version={check.latest.version} /> : null}
        </section>
      ) : null}

      <div className="operation-risk-grid">
        {!index?.enabled ? <OperationRiskCard title="Updater disabled" description="Set UPDATER_ENABLED=true di cPanel sebelum install/rollback." tone="red" /> : null}
        <OperationRiskCard title="cPanel-safe" description="Tidak mengandalkan systemd/symlink release. Ikuti flow hosting cPanel." tone="green" />
        {index?.driver === "cpanel" && !index.frontend_restart_command_configured ? <OperationRiskCard title="Restart manual" description="Setelah update, restart Node.js App dari menu cPanel bila frontend berubah." tone="amber" /> : null}
        {latestUpdate?.manifest?.["frontend_restart_required"] ? <OperationRiskCard title="Frontend restart required" description="Manifest meminta restart. Jalankan restart Node.js App dari cPanel." tone="amber" /> : null}
        <OperationRiskCard title="Repo private butuh token" description="Set UPDATER_GITHUB_TOKEN (fine-grained PAT dengan contents:read) di .env cPanel. Tanpa token, /repos/.../releases/latest dan asset download keduanya gagal 404." tone="amber" />
        <OperationRiskCard title="Rollback hati-hati" description="Rollback mengembalikan artefak terakhir. Pakai setelah cek log/error." tone="red" />
      </div>

      {error ? <div className="cms-alert cms-alert--danger">{error}</div> : null}

      <UpdateStatusCard update={latestUpdate} />
      <UpdateProgressPanel update={latestUpdate} reconnecting={reconnecting} />
      <OperationDangerZone
        title="Rollback rilis terakhir"
        description="Gunakan hanya setelah membaca log. Rollback mengembalikan artefak backup terakhir dan bisa membutuhkan restart manual di cPanel."
        action={(
          <OperationButton tone="danger" isLoading={action === "rollback"} disabled={!!action || !index?.enabled} onClick={() => runAction("rollback", rollbackSystemUpdate)}>
            Rollback terakhir
          </OperationButton>
        )}
      />
      <UpdateHistoryTable updates={index?.data ?? []} />
    </div>
  );
}

function formatCheckedAt(iso: string): string {
  try {
    return new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeStyle: "short" }).format(new Date(iso));
  } catch {
    return iso;
  }
}

function AutoCheckBanner({ autoCheck, currentVersion }: { autoCheck: SystemUpdateAutoCheck; currentVersion: string }) {
  if (autoCheck.error) {
    return (
      <div className="cms-alert cms-alert--warning">
        <strong>Auto-check terakhir gagal.</strong> {autoCheck.error}. Cek UPDATER_GITHUB_TOKEN dan koneksi keluar dari server.
        <div className="text-xs opacity-70">Dicek {formatCheckedAt(autoCheck.checked_at)}.</div>
      </div>
    );
  }

  if (autoCheck.update_available) {
    return (
      <div className="cms-alert cms-alert--info">
        <strong>Update tersedia: v{autoCheck.latest_version}</strong> (current v{currentVersion}). Klik &ldquo;Cek update&rdquo; lalu &ldquo;Install rilis&rdquo;.
        <div className="text-xs opacity-70">Dicek {formatCheckedAt(autoCheck.checked_at)} via cron tiap 6 jam.</div>
      </div>
    );
  }

  return (
    <div className="cms-alert cms-alert--success">
      Versi sudah terbaru (v{autoCheck.latest_version ?? currentVersion}). Auto-check OK {formatCheckedAt(autoCheck.checked_at)}.
    </div>
  );
}

function ReleaseNotesPanel({ body, version }: { body: string; version: string }) {
  const lines = body.split(/\r?\n/);

  return (
    <details className="operation-release-notes mt-4" open>
      <summary>Catatan rilis v{version}</summary>
      <pre className="operation-release-notes__body">
        {lines.map((line, i) => (
          <span key={i}>{line}
            {"\n"}</span>
        ))}
      </pre>
    </details>
  );
}
