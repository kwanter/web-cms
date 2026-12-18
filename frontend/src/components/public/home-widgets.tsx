"use client";

import Link from "next/link";

import { surveyLabel } from "@/lib/cms-mappers/survey";

import type { ListItem } from "@/lib/cms-types";

const EDU_LABELS: Array<[key: string, label: string]> = [
  ["tidak_sekolah", "Tidak Sekolah"],
  ["sd", "SD"],
  ["smp", "SMP"],
  ["sma_smk", "SMA/SMK"],
  ["d1", "D1"],
  ["d2", "D2"],
  ["d3", "D3"],
  ["d4", "D4"],
  ["s1", "S1"],
  ["s2", "S2"],
  ["s3", "S3"],
];

const SURVEY_NAMES: Record<string, string> = {
  "SKM": "Survei Kepuasan Masyarakat",
  "IPAK": "Indeks Persepsi Anti Korupsi",
  "SPKP": "Survei Persepsi Kualitas Pelayanan",
};

function sidebarPostMeta(meta: string | undefined, category: "Ucapan" | "Prestasi") {
  const suffix = ` • ${category}`;
  return meta?.endsWith(suffix) ? meta.slice(0, -suffix.length) : meta;
}

type SurveyTone = "skm" | "ipk" | "spkp" | "default";

function surveyTone(title: string): SurveyTone {
  const lower = title.toLowerCase();
  if (lower.includes("skm")) return "skm";
  if (lower.includes("ipk") || lower.includes("ipak")) return "ipk";
  if (lower.includes("spkp")) return "spkp";
  return "default";
}

/**
 * Survey items arrive as `"<TYPE> <score>"` titles (mapSidebarSlide in
 * cms-mappers/home.ts), e.g. "SKM 89.50" or "SPKP -". Returns null when the
 * last token is not a numeric score.
 */
function surveyScore(title: string): string | null {
  const parts = title.trim().split(/\s+/);
  const token = parts.length > 1 ? parts[parts.length - 1] : "";
  return /^\d+([.,]\d+)?$/.test(token) ? token.replace(",", ".") : null;
}

export function SurveySidebarWidget({ items, formUrl }: { items: ListItem[]; formUrl?: string }) {
  const href = formUrl || "/survei";

  return (
    <div className="survey-widget">
      <p className="survey-widget__title">Survei</p>
      {items.map((item, i) => {
        const tone = surveyTone(item.title);
        const score = surveyScore(item.title);
        const badge = tone === "default" ? item.title.slice(0, 6) : surveyLabel(tone);
        const name = tone === "default" ? item.title.slice(0, 32) : SURVEY_NAMES[badge];
        const max = item.scoreMax ?? 100;
        const pct =
          score === null || max <= 0
            ? 0
            : Math.min(100, Math.max(0, (parseFloat(score) / max) * 100));
        return (
          <div
            key={`survey-${i}`}
            className={`survey-widget__card survey-widget__card--${tone}`}
          >
            <a href={item.href ?? "/survei"} className="survey-widget__card-link">
              <span className="survey-widget__head">
                <span className="survey-widget__badge">
                  {badge}
                </span>
                <span className="survey-widget__name">{name}</span>
              </span>
              <span
                className="survey-widget__score"
                aria-label={`Nilai ${score ?? "–"} dari ${max}`}
              >
                <span className="survey-widget__score-value">{score ?? "–"}</span>
                <span className="survey-widget__score-out-of">/{max}</span>
              </span>
              <span className="survey-widget__bar" aria-hidden="true">
                <span className="survey-widget__bar-fill" style={{ width: `${pct}%` }} />
              </span>
              {(item.meta || item.description) && (
                <span className="survey-widget__meta">
                  {item.meta && <span className="survey-widget__period">{item.meta}</span>}
                  {item.description && <span className="survey-widget__desc">{item.description}</span>}
                </span>
              )}
              {item.respondents && (
                <span className="survey-widget__respondents">
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2" />
                    <circle cx="9" cy="7" r="4" />
                    <path d="M23 21v-2a4 4 0 00-3-3.87M16 3.13a4 4 0 010 7.75" />
                  </svg>
                  {item.respondents.total !== null && `${item.respondents.total} responden`}
                  {(item.respondents.male !== null || item.respondents.female !== null) && (
                    <>
                      {item.respondents.total !== null && " · "}
                      L {item.respondents.male ?? "–"}
                      {" · P "}
                      {item.respondents.female ?? "–"}
                    </>
                  )}
                </span>
              )}
            </a>
            {item.respondents?.education && Object.keys(item.respondents.education).length > 0 && (
              <details className="survey-widget__education">
                <summary className="survey-widget__education-summary">Rincian responden</summary>
                <span className="survey-widget__education-grid">
                  {EDU_LABELS.map(([key, label]) => (
                    <span key={key} className="survey-widget__education-item">
                      <span className="survey-widget__education-label">{label}</span>
                      <span className="survey-widget__education-count">
                        {item.respondents?.education?.[key] ?? 0}
                      </span>
                    </span>
                  ))}
                </span>
              </details>
            )}
          </div>
        );
      })}
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        className="survey-widget__cta"
      >
        <svg
          width="16"
          height="16"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M16 4h2a2 2 0 012 2v14a2 2 0 01-2 2H6a2 2 0 01-2-2V6a2 2 0 012-2h2" />
          <rect x="8" y="2" width="8" height="4" rx="1" ry="1" />
          <path d="M9 14l2 2 4-4" />
        </svg>
        Isi Survei
        <svg
          width="14"
          height="14"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="survey-widget__cta-arrow"
        >
          <path d="M5 12h14M12 5l7 7-7 7" />
        </svg>
        <span className="sr-only">(terbuka di tab baru)</span>
      </a>
    </div>
  );
}

export function AchievementWidget({ items }: { items: ListItem[] }) {
  return (
    <div className="achievement-widget">
      <p className="achievement-widget__title">
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="8" r="7" />
          <polyline points="8.21 13.89 7 23 12 20 17 23 15.79 13.88" />
        </svg>
        Prestasi / Sertifikat
      </p>
      {items.map((item, i) => (
        <a
          key={`ach-${i}`}
          href={item.href}
          className="achievement-widget__card"
        >
          <div className="achievement-widget__strip" />
          <div className="achievement-widget__body">
            <span className="achievement-widget__name">{item.title}</span>
            {sidebarPostMeta(item.meta, "Prestasi") && <span className="achievement-widget__meta">{sidebarPostMeta(item.meta, "Prestasi")}</span>}
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className="achievement-widget__arrow">
              <path d="M5 12h14M12 5l7 7-7 7" />
            </svg>
          </div>
        </a>
      ))}
      <Link href="/prestasi" className="achievement-widget__cta">
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="8" r="7" />
          <polyline points="8.21 13.89 7 23 12 20 17 23 15.79 13.88" />
        </svg>
        Lihat Semua
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className="achievement-widget__cta-arrow">
          <path d="M5 12h14M12 5l7 7-7 7" />
        </svg>
      </Link>
    </div>
  );
}

export function UcapanWidget({ items }: { items: ListItem[] }) {
  return (
    <div className="ucapan-widget">
      <p className="ucapan-widget__title">
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M21 15a2 2 0 01-2 2H7l-4 4V5a2 2 0 012-2h14a2 2 0 012 2z" />
        </svg>
        Ucapan Terkini
      </p>
      {items.map((item, i) => (
        <a
          key={`ucp-${i}`}
          href={item.href}
          className="ucapan-widget__card"
        >
          <div className="ucapan-widget__strip" />
          <div className="ucapan-widget__body">
            <span className="ucapan-widget__name">{item.title}</span>
            {sidebarPostMeta(item.meta, "Ucapan") && <span className="ucapan-widget__meta">{sidebarPostMeta(item.meta, "Ucapan")}</span>}
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className="ucapan-widget__arrow">
              <path d="M5 12h14M12 5l7 7-7 7" />
            </svg>
          </div>
        </a>
      ))}
    </div>
  );
}
