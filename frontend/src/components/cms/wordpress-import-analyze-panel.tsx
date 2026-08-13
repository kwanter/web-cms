"use client";

import { OperationMetricCard, OperationStatusPill } from "@/components/cms/operation-console";

import type { WordPressAnalyzeResponse } from "@/lib/cms-admin-types";

export function WordPressImportAnalyzePanel({ analysis }: { analysis: WordPressAnalyzeResponse | null }) {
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
        <OperationMetricCard label="Tag" value={analysis.tags?.length ?? 0} hint="Disimpan ke tabel tags" />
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
