"use client";

import Link from "next/link";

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
  "IPK": "Indeks Persepsi Korupsi",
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
  if (lower.includes("ipk")) return "ipk";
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
        const name = tone === "default" ? item.title.slice(0, 32) : SURVEY_NAMES[tone.toUpperCase()];
        const max = item.scoreMax ?? 100;
        const pct =
          score === null || max <= 0
            ? 0
            : Math.min(100, Math.max(0, (parseFloat(score) / max) * 100));
        return (
          <a
            key={`survey-${i}`}
            href={item.href ?? "/survei"}
            className={`survey-widget__card survey-widget__card--${tone}`}
          >
            <span className="survey-widget__head">
              <span className="survey-widget__badge">
                {tone === "default" ? item.title.slice(0, 6) : tone.toUpperCase()}
              </span>
              <span className="survey-widget__name">{name}</span>
              <span className="survey-widget__score">
                {score ?? "–"}
                <span className="survey-widget__score-out-of">/{max}</span>
              </span>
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
            {item.respondents?.education && Object.keys(item.respondents.education).length > 0 && (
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
            )}
          </a>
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

export function RoleModelAgenPerubahanWidget() {
  return (
    <div className="role-model-widget">
      <p className="role-model-widget__title">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
          <circle cx="9" cy="7" r="4" />
          <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
          <path d="M16 3.13a4 4 0 0 1 0 7.75" />
        </svg>
        Role Model &amp; Agen Perubahan
      </p>

      <div className="role-model-widget__list">
        <Link href="/halaman/profil-role-model" className="role-model-widget__card">
          <div className="role-model-widget__icon role-model-widget__icon--gold" aria-hidden="true">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="8" r="7" />
              <polyline points="8.21 13.89 7 23 12 20 17 23 15.79 13.88" />
            </svg>
          </div>
          <div className="role-model-widget__body">
            <span className="role-model-widget__badge role-model-widget__badge--gold">Integritas &amp; Teladan</span>
            <span className="role-model-widget__name">Profil Role Model</span>
            <span className="role-model-widget__desc">Keteladanan perilaku dan integritas pegawai</span>
          </div>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className="role-model-widget__arrow" aria-hidden="true">
            <path d="M5 12h14M12 5l7 7-7 7" />
          </svg>
        </Link>

        <Link href="/halaman/profil-agen-perubahan" className="role-model-widget__card">
          <div className="role-model-widget__icon role-model-widget__icon--teal" aria-hidden="true">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 2v4M12 18v4M4.93 4.93l2.83 2.83M16.24 16.24l2.83 2.83M2 12h4M18 12h4M4.93 19.07l2.83-2.83M16.24 7.76l2.83-2.83" />
            </svg>
          </div>
          <div className="role-model-widget__body">
            <span className="role-model-widget__badge role-model-widget__badge--teal">Inovasi &amp; Reformasi</span>
            <span className="role-model-widget__name">Profil Agen Perubahan</span>
            <span className="role-model-widget__desc">Pelopor pembaruan dan budaya kerja berprestasi</span>
          </div>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className="role-model-widget__arrow" aria-hidden="true">
            <path d="M5 12h14M12 5l7 7-7 7" />
          </svg>
        </Link>
      </div>
    </div>
  );
}
