"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

import {
  OperationHero,
  OperationActionBar,
  OperationButton,
  OperationMetricCard,
  OperationRiskCard,
  OperationStatusPill,
  OperationStep,
} from "@/components/cms/operation-console";
import {
  analyzeWordPressImport,
  dispatchWordPressMediaImport,
  dryRunWordPressImport,
  getWordPressImportStatus,
  runWordPressImport,
} from "@/lib/cms-admin-client";

import type {
  WordPressAnalyzeResponse,
  WordPressImportRun,
  WordPressImportStatusResponse,
} from "@/lib/cms-admin-types";

type ActionName = "analyze" | "dry-run" | "import" | "import-media" | "refresh";

function formatDate(value: string | null | undefined) {
  if (!value) return "-";
  return new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeStyle: "short" }).format(new Date(value));
}

function statusLabel(status: string | undefined) {
  if (!status) return "Belum ada";
  return ({ running: "Berjalan", success: "Sukses", partial: "Sebagian", failed: "Gagal" } as Record<string, string>)[status] ?? status;
}

function statusTone(status: string | undefined): "green" | "amber" | "red" | "blue" | "neutral" {
  if (status === "success") return "green";
  if (status === "partial" || status === "running") return "amber";
  if (status === "failed") return "red";
  return "neutral";
}

function runMeta(run: WordPressImportRun | null): Record<string, unknown> {
  const meta = run?.meta_json;
  return meta && typeof meta === "object" && !Array.isArray(meta) ? meta : {};
}

function metaNumber(meta: Record<string, unknown>, key: string): number | null {
  const value = meta[key];
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function metaText(meta: Record<string, unknown>, key: string): string | null {
  const value = meta[key];
  return typeof value === "string" && value !== "" ? value : null;
}

function metaBool(meta: Record<string, unknown>, key: string): boolean | null {
  const value = meta[key];
  return typeof value === "boolean" ? value : null;
}

function formatMaybeNumber(value: number | null) {
  return value ?? "-";
}

function RunCard({ run }: { run: WordPressImportRun | null }) {
  if (!run) {
    return (
      <section className="operation-panel">
        <div className="operation-panel__header">
          <div>
            <p className="operation-panel__muted">Run terbaru</p>
            <h2>Belum ada import</h2>
          </div>
          <OperationStatusPill>Idle</OperationStatusPill>
        </div>
        <p className="operation-panel__muted">Mulai dari Analisis untuk membaca REST API tanpa menulis data.</p>
        <ol className="operation-mini-steps">
          <li><span>1</span><strong>Analisis sumber</strong></li>
          <li><span>2</span><strong>Simulasi dry run</strong></li>
          <li><span>3</span><strong>Import batch kecil</strong></li>
        </ol>
      </section>
    );
  }

  const meta = runMeta(run);
  const mediaSuccess = metaNumber(meta, "media_success");
  const mediaSkipped = metaNumber(meta, "media_skipped");
  const mediaFailed = metaNumber(meta, "media_failed");
  const warningCount = metaNumber(meta, "warning_count");
  const missedUrls = metaNumber(meta, "missed_in_scope_url_count");
  const runPage = metaNumber(meta, "page");
  const runLimit = metaNumber(meta, "limit");
  const runOnlyType = metaText(meta, "only_type") ?? "post";
  const runWithPages = metaBool(meta, "with_pages") ?? false;
  const hasMediaCounters = [mediaSuccess, mediaSkipped, mediaFailed, warningCount, missedUrls].some((value) => value !== null);

  return (
    <section className="operation-panel">
      <div className="operation-panel__header">
        <div>
          <p className="operation-panel__muted">Run terbaru</p>
          <h2>#{run.id} · {statusLabel(run.status)}</h2>
        </div>
        <OperationStatusPill tone={statusTone(run.status)}>{run.status}</OperationStatusPill>
      </div>
      <div className="operation-run-timeline">
        <div className="operation-run-timeline__row"><strong>Mulai</strong><span>{formatDate(run.started_at)}</span></div>
        <div className="operation-run-timeline__row"><strong>Selesai</strong><span>{formatDate(run.finished_at)}</span></div>
        <div className="operation-run-timeline__row"><strong>Sumber</strong><span>{run.source_path}</span></div>
        <div className="operation-run-timeline__row"><strong>Scope</strong><span>{runOnlyType === "post" && !runWithPages ? "Posts only" : `${runOnlyType}${runWithPages ? " + pages" : ""}`}</span></div>
        <div className="operation-run-timeline__row"><strong>Batch</strong><span>Page {formatMaybeNumber(runPage)} · Limit {formatMaybeNumber(runLimit)}</span></div>
      </div>
      {hasMediaCounters ? (
        <div className="operation-metric-grid mt-4">
          <OperationMetricCard label="Media OK" value={formatMaybeNumber(mediaSuccess)} tone="green" hint="File tersimpan" />
          <OperationMetricCard label="Media skip" value={formatMaybeNumber(mediaSkipped)} tone="amber" hint="Eksternal/non-image" />
          <OperationMetricCard label="Media gagal" value={formatMaybeNumber(mediaFailed)} tone={mediaFailed ? "red" : "neutral"} hint="Perlu retry/audit" />
          <OperationMetricCard label="Warning" value={formatMaybeNumber(warningCount)} tone={warningCount ? "amber" : "green"} hint={`Sisa URL: ${formatMaybeNumber(missedUrls)}`} />
        </div>
      ) : null}
      {run.error_message ? <div className="cms-alert cms-alert--danger mt-4">{run.error_message}</div> : null}
    </section>
  );
}

function AnalyzePanel({ analysis }: { analysis: WordPressAnalyzeResponse | null }) {
  if (!analysis) return null;

  return (
    <section className="operation-panel">
      <div className="operation-panel__header">
        <div>
          <p className="operation-panel__muted">Analisis REST API</p>
          <h2>{analysis.base_url}</h2>
        </div>
        <OperationStatusPill tone="blue">No writes</OperationStatusPill>
      </div>

      <div className="operation-metric-grid">
        <OperationMetricCard label="Total post" value={analysis.posts_count} tone="blue" hint="Dibaca dari WordPress REST" />
        <OperationMetricCard label="Total halaman" value={analysis.pages_count ?? 0} tone="amber" hint="Page statis dari WP" />
        <OperationMetricCard label="Total media" value={analysis.media_count} tone="amber" hint="Import via CLI/Queue" />
        <OperationMetricCard label="Kategori" value={analysis.categories.length} hint="Mapping otomatis bila tersedia" />
        <OperationMetricCard label="Tag" value={analysis.tags?.length ?? 0} hint="Disimpan ke tags_json" />
        <OperationMetricCard label="Warning" value={analysis.warnings.length} tone={analysis.warnings.length ? "amber" : "green"} hint="Perlu dicek sebelum import" />
      </div>

      {analysis.warnings.length ? (
        <div className="cms-alert cms-alert--warning mt-4">
          {analysis.warnings.map((warning) => <p key={warning}>{warning}</p>)}
        </div>
      ) : null}

      <div className="mt-4">
        <h3>Kategori</h3>
        <div className="operation-chip-list mt-2">
          {analysis.categories.map((category) => (
            <OperationStatusPill key={`${category.id}-${category.slug}`} tone="blue">
              {category.name} → {category.mapped_to ?? category.slug} ({category.count ?? 0})
            </OperationStatusPill>
          ))}
          {analysis.categories.length === 0 ? <p className="operation-panel__muted">Tidak ada kategori.</p> : null}
        </div>
      </div>

      <div className="mt-4">
        <h3>Sample post</h3>
        <div className="mt-2 grid gap-2 md:grid-cols-2">
          {analysis.sample_posts.map((post) => (
            <div key={`${post.id}-${post.slug}`} className="operation-risk-card">
              <h3>{post.title || post.slug}</h3>
              <p>{post.slug} · {post.embedded_media_count ?? 0} media embed</p>
              {(post.categories?.length ?? 0) > 0 ? (
                <div className="operation-chip-list mt-2">
                  {post.categories?.map((cat) => (
                    <OperationStatusPill key={`${post.id}-${cat}`} tone="blue">{cat}</OperationStatusPill>
                  ))}
                </div>
              ) : null}
              {(post.tags?.length ?? 0) > 0 ? (
                <div className="operation-chip-list mt-1">
                  {post.tags?.map((tag) => (
                    <OperationStatusPill key={`${post.id}-tag-${tag}`} tone="neutral">#{tag}</OperationStatusPill>
                  ))}
                </div>
              ) : null}
            </div>
          ))}
        </div>
      </div>

      {(analysis.tags?.length ?? 0) > 0 ? (
        <div className="mt-4">
          <h3>Tag tersedia ({analysis.tags?.length})</h3>
          <div className="operation-chip-list mt-2">
            {analysis.tags?.slice(0, 30).map((tag) => (
              <OperationStatusPill key={`tag-${tag.id}-${tag.slug}`} tone="neutral">
                #{tag.name} ({tag.count ?? 0})
              </OperationStatusPill>
            ))}
          </div>
        </div>
      ) : null}

      {(analysis.sample_pages?.length ?? 0) > 0 ? (
        <div className="mt-4">
          <h3>Sample halaman ({analysis.sample_pages?.length})</h3>
          <div className="mt-2 grid gap-2 md:grid-cols-2">
            {analysis.sample_pages?.map((page) => (
              <div key={`page-${page.id}-${page.slug}`} className="operation-risk-card">
                <h3>{page.title || page.slug}</h3>
                <p>{page.slug} · parent={page.parent ?? 0} · {page.embedded_media_count ?? 0} media embed</p>
                {page.has_featured_media ? <OperationStatusPill tone="blue">Featured media</OperationStatusPill> : null}
              </div>
            ))}
          </div>
        </div>
      ) : null}
    </section>
  );
}

export default function WordPressImportPage() {
  const [status, setStatus] = useState<WordPressImportStatusResponse | null>(null);
  const [analysis, setAnalysis] = useState<WordPressAnalyzeResponse | null>(null);
  const [baseUrl, setBaseUrl] = useState("https://www.pn-tanahgrogot.go.id");
  const [limit, setLimit] = useState(10);
  const [mediaPage, setMediaPage] = useState(1);
  const [mediaLimit, setMediaLimit] = useState(25);
  const [noMedia, setNoMedia] = useState(true);
  const [force, setForce] = useState(false);
  const [loading, setLoading] = useState(true);
  const [action, setAction] = useState<ActionName | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const latest = useMemo(() => status?.latest ?? null, [status]);
  const canImport = limit >= 1 && limit <= 20 && noMedia;
  const canDispatchMedia = mediaPage >= 1 && mediaLimit >= 1 && mediaLimit <= 500;

  const refresh = useCallback(async () => {
    const data = await getWordPressImportStatus();
    setStatus(data);
    setBaseUrl((current) => current || data.default_base_url);
  }, []);

  useEffect(() => {
    refresh()
      .catch((err) => setError(err instanceof Error ? err.message : "Gagal memuat status import."))
      .finally(() => setLoading(false));
  }, [refresh]);

  async function runAction(name: ActionName, fn: () => Promise<void>) {
    setAction(name);
    setError(null);
    setMessage(null);
    try {
      await fn();
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Aksi gagal. Cek koneksi/API lalu ulangi." );
    } finally {
      setAction(null);
    }
  }

  const payload = { base_url: baseUrl, limit, no_media: noMedia, force, with_pages: false, only_type: "post" as const };
  const mediaPayload = {
    base_url: baseUrl,
    page: mediaPage,
    limit: mediaLimit,
    force,
    only_type: "post" as const,
    with_pages: false as const,
  };

  if (loading) return <div className="cms-page operation-page"><p>Memuat importer...</p></div>;

  return (
    <div className="cms-page operation-page wordpress-import-page">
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
          <OperationButton tone="ghost" isLoading={action === "refresh"} disabled={!!action} onClick={() => runAction("refresh", refresh)}>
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

      {error ? <div className="cms-alert cms-alert--danger">{error}</div> : null}
      {message ? <div className="cms-alert cms-alert--info">{message}</div> : null}
      {!canImport ? <div className="cms-alert cms-alert--warning">Import batch aktif hanya jika limit 1–20 dan Tanpa media dicentang.</div> : null}
      {!canDispatchMedia ? <div className="cms-alert cms-alert--warning">Import media queue membutuhkan Page minimal 1 dan Limit 1–500.</div> : null}

      <section className="operation-panel">
        <div className="operation-panel__header">
          <div>
            <p className="operation-panel__muted">Sumber</p>
            <h2>REST API lama</h2>
          </div>
          <OperationStatusPill tone={canImport ? "green" : "amber"}>{canImport ? "Ready" : "Blocked"}</OperationStatusPill>
        </div>
        <div className="operation-form-grid">
          <label className="operation-field operation-field--url">
            <span className="operation-field__label">Base URL</span>
            <input className="cms-input operation-field__input" value={baseUrl} onChange={(event) => setBaseUrl(event.target.value)} placeholder="https://www.pn-tanahgrogot.go.id" />
            <span className="operation-field-hint">Contoh: https://www.pn-tanahgrogot.go.id</span>
          </label>
          <label className="operation-field operation-field--limit">
            <span className="operation-field__label">Limit batch</span>
            <input className="cms-input operation-field__input" type="number" min={1} max={20} value={limit} onChange={(event) => setLimit(Number(event.target.value))} />
            <span className="operation-field-hint">Maks. 20 agar aman dari timeout cPanel.</span>
          </label>
        </div>
        <div className="operation-form-grid mt-4">
          <label className="operation-field operation-field--limit">
            <span className="operation-field__label">Page media</span>
            <input className="cms-input operation-field__input" type="number" min={1} value={mediaPage} onChange={(event) => setMediaPage(Number(event.target.value))} />
            <span className="operation-field-hint">Mulai dari page WordPress REST ini.</span>
          </label>
          <label className="operation-field operation-field--limit">
            <span className="operation-field__label">Limit media</span>
            <input className="cms-input operation-field__input" type="number" min={1} max={500} value={mediaLimit} onChange={(event) => setMediaLimit(Number(event.target.value))} />
            <span className="operation-field-hint">Maks. 500 per queue run.</span>
          </label>
        </div>
        <div className="operation-option-row">
          <label className="operation-option">
            <input type="checkbox" checked={noMedia} onChange={(event) => setNoMedia(event.target.checked)} />
            <span><strong>Tanpa media</strong><span>Wajib untuk import browser. Media via CLI/Queue nanti.</span></span>
          </label>
          <label className="operation-option">
            <input type="checkbox" checked={force} onChange={(event) => setForce(event.target.checked)} />
            <span><strong>Force reimport</strong><span>Advanced. Pakai hanya bila perlu.</span></span>
          </label>
          <div className="operation-option">
            <span><strong>Posts only</strong><span>Dashboard ini tidak menjalankan import halaman WordPress.</span></span>
          </div>
        </div>
        <OperationActionBar
          hint={canImport ? "Aman untuk batch kecil. Jalankan dry run sebelum import nyata." : "Import browser wajib limit 1–20 dan Tanpa media aktif."}
        >
          <OperationButton tone="blue" isLoading={action === "analyze"} disabled={!!action} onClick={() => runAction("analyze", async () => setAnalysis(await analyzeWordPressImport({ base_url: baseUrl })))}>
            Analisis sumber
          </OperationButton>
          <OperationButton tone="amber" isLoading={action === "dry-run"} disabled={!!action} onClick={() => runAction("dry-run", async () => { const res = await dryRunWordPressImport(payload); setMessage(`Dry-run selesai. Run #${res.data.id}`); })}>
            Simulasi dry run
          </OperationButton>
          <OperationButton tone="green" isLoading={action === "import"} disabled={!!action || !canImport} onClick={() => runAction("import", async () => { const res = await runWordPressImport(payload); setMessage(res.message ?? `Import selesai. Run #${res.data.id}`); })}>
            Import {limit} konten
          </OperationButton>
          <OperationButton tone="amber" isLoading={action === "import-media"} disabled={!!action || !canDispatchMedia} onClick={() => runAction("import-media", async () => { const res = await dispatchWordPressMediaImport(mediaPayload); setMessage(`${res.message} Page ${res.page}, limit ${res.limit ?? "semua"}, scope ${res.only_type}.`); })}>
            Import media page {mediaPage}
          </OperationButton>
        </OperationActionBar>
      </section>

      <AnalyzePanel analysis={analysis} />
      <RunCard run={latest} />

      <section className="operation-panel">
        <div className="operation-panel__header"><h2>Riwayat import</h2></div>
        <div className="overflow-x-auto">
          <table className="operation-table">
            <thead><tr><th>ID</th><th>Status</th><th>Imported</th><th>Skipped</th><th>Failed</th><th>Media OK</th><th>Media gagal</th><th>Selesai</th></tr></thead>
            <tbody>
              {(status?.data ?? []).map((run) => (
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
              {(status?.data ?? []).length === 0 ? (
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
    </div>
  );
}
