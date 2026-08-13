"use client";

import {
  OperationButton,
  OperationHero,
  OperationMetricCard,
  OperationRiskCard,
  OperationStatusPill,
  OperationStep,
} from "@/components/cms/operation-console";
import { statusLabel, statusTone, type WordPressImportActionName } from "@/lib/wordpress-import-utils";

import type { WordPressImportRun } from "@/lib/cms-admin-types";

interface WordPressImportOverviewProps {
  latest: WordPressImportRun | null;
  action: WordPressImportActionName | null;
  onRefresh: () => void;
}

export function WordPressImportOverview({ latest, action, onRefresh }: WordPressImportOverviewProps) {
  return (
    <>
      <OperationHero
        eyebrow="WordPress REST importer"
        title="Import WordPress"
        description="Migrasi konten lama secara bertahap dan aman. Browser hanya untuk batch kecil tanpa media; full import menunggu queue/cron cPanel."
        tone="blue"
        meta={(
          <>
            <OperationStatusPill tone="blue">Scope: Posts only</OperationStatusPill>
            <OperationStatusPill tone="amber">Media: Queue</OperationStatusPill>
            <OperationStatusPill>Limit: 1–20</OperationStatusPill>
          </>
        )}
        actions={(
          <OperationButton tone="ghost" isLoading={action === "refresh"} disabled={!!action} onClick={onRefresh}>
            Refresh status
          </OperationButton>
        )}
      />

      <div className="operation-metric-grid">
        <OperationMetricCard label="Status terbaru" value={statusLabel(latest?.status)} tone={statusTone(latest?.status)} hint={latest ? `Run #${latest.id}` : "Belum ada run"} />
        <OperationMetricCard label="Imported" value={latest?.imported_count ?? 0} tone="green" hint="Konten masuk CMS" />
        <OperationMetricCard label="Skipped" value={latest?.skipped_count ?? 0} tone="amber" hint="Duplikat/terlewati" />
        <OperationMetricCard label="Failed" value={latest?.failed_count ?? 0} tone={latest?.failed_count ? "red" : "neutral"} hint="Butuh tindak lanjut" />
      </div>

      <div className="operation-stepper">
        <OperationStep index={1} title="Analyze" description="Baca REST API lama. Tidak menulis data." tone="blue" />
        <OperationStep index={2} title="Dry Run" description="Simulasi posts-only run sebelum import." tone="amber" />
        <OperationStep index={3} title="Import Batch" description="Tulis konten kecil, tanpa media, limit 1–20." tone="green" />
      </div>

      <div className="operation-risk-grid">
        <OperationRiskCard title="Backup DB dulu" description="Ambil backup sebelum import nyata agar rollback data aman." tone="amber" />
        <OperationRiskCard title="Media via Queue" description="Tombol Import media (Queue) mengirim posts-only job ke queue imports. Jalankan php artisan queue:work --queue=imports di server." tone="amber" />
        <OperationRiskCard title="Resume per page" description="Gunakan Page dan Limit media untuk melanjutkan batch tanpa mengulang semua post." tone="blue" />
      </div>
    </>
  );
}
