"use client";

import { notFound } from "next/navigation";
import { useCallback, useMemo, useState } from "react";

import {
  OperationActionBar,
  OperationButton,
  OperationStatusPill,
} from "@/components/cms/operation-console";
import { WordPressImportAnalyzePanel } from "@/components/cms/wordpress-import-analyze-panel";
import { WordPressImportOverview } from "@/components/cms/wordpress-import-overview";
import { WordPressImportRunCard } from "@/components/cms/wordpress-import-run-card";
import { WordPressImportRunHistory } from "@/components/cms/wordpress-import-run-history";
import { useWordPressImport } from "@/hooks/use-wordpress-import";
import {
  analyzeWordPressImport,
  dispatchWordPressMediaImport,
  dryRunWordPressImport,
  runWordPressImport,
} from "@/lib/cms-admin-client";
import {
  isWordPressImportEnabled,
  type WordPressImportActionName,
} from "@/lib/wordpress-import-utils";

import type { WordPressAnalyzeResponse } from "@/lib/cms-admin-types";


export default function WordPressImportPage() {
  const [baseUrl, setBaseUrl] = useState("https://www.pn-tanahgrogot.go.id");
  const [analysis, setAnalysis] = useState<WordPressAnalyzeResponse | null>(null);
  const [limit, setLimit] = useState(10);
  const [mediaPage, setMediaPage] = useState(1);
  const [mediaLimit, setMediaLimit] = useState(25);
  const [noMedia, setNoMedia] = useState(true);
  const [force, setForce] = useState(false);
  const [action, setAction] = useState<WordPressImportActionName | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const handleDefaultBaseUrl = useCallback((url: string) => {
    setBaseUrl((current) => current || url);
  }, []);

  const { status, loading, error, refresh } = useWordPressImport(handleDefaultBaseUrl);

  const latest = useMemo(() => status?.latest ?? null, [status]);
  const canImport = limit >= 1 && limit <= 20 && noMedia;
  const canDispatchMedia = mediaPage >= 1 && mediaLimit >= 1 && mediaLimit <= 500;

  async function runAction(name: WordPressImportActionName, fn: () => void | Promise<void>) {
    setAction(name);
    setActionError(null);
    setMessage(null);
    try {
      await fn();
      await refresh();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Aksi gagal. Cek koneksi/API lalu ulangi." );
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

  const errorMessage = error ?? actionError;

  // Round-8 freeze mirror: backend 404s these routes unless
  // WORDPRESS_IMPORT_ENABLED=true; the page must not render against them.
  if (!isWordPressImportEnabled()) notFound();

  if (loading && !status) return <div className="cms-page operation-page"><p>Memuat importer...</p></div>;

  return (
    <div className="cms-page operation-page wordpress-import-page">
      <WordPressImportOverview latest={latest} action={action} onRefresh={() => runAction("refresh", refresh)} />

      {errorMessage ? <div className="cms-alert cms-alert--danger">{errorMessage}</div> : null}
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

      <WordPressImportAnalyzePanel analysis={analysis} />
      <WordPressImportRunCard run={latest} />
      <WordPressImportRunHistory runs={status?.data ?? []} />
    </div>
  );
}
