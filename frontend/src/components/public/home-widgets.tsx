"use client";

import Link from "next/link";

import type { ListItem } from "@/lib/cms-types";

export function SurveySidebarWidget({ items, formUrl }: { items: ListItem[]; formUrl?: string }) {
  const href = formUrl || "/survei";
  const SURVEY_NAMES: Record<string, string> = {
    "SKM": "Survei Kepuasan Masyarakat",
    "IPK": "Indeks Persepsi Korupsi",
    "SPKP": "Survei Persepsi Kualitas Pelayanan",
  };

  function getSurveyKey(title: string): string | null {
    const lower = title.toLowerCase();
    if (lower.includes("skm")) return "SKM";
    if (lower.includes("ipk")) return "IPK";
    if (lower.includes("spkp")) return "SPKP";
    return null;
  }

  function getStripClass(title: string): string {
    const lower = title.toLowerCase();
    if (lower.includes("skm")) return "survey-widget__strip--skm";
    if (lower.includes("ipk")) return "survey-widget__strip--ipk";
    if (lower.includes("spkp")) return "survey-widget__strip--spkp";
    return "survey-widget__strip--default";
  }

  function getScore(title: string): string | null {
    const match = title.match(/\d+[.,]\d+/);
    return match ? match[0].replace(",", ".") : null;
  }

  return (
    <div className="survey-widget">
      <p className="survey-widget__title">Survei</p>
      {items.map((item, i) => {
        const score = getScore(item.title);
        const key = getSurveyKey(item.title);
        return (
          <div key={`survey-${i}`} className="survey-widget__card">
            <div className={`survey-widget__strip ${getStripClass(item.title)}`} />
            <div className="survey-widget__body">
              {key ? (
                <>
                  <span className="survey-widget__acronym">{key}</span>
                  <span className="survey-widget__acronym-full">{SURVEY_NAMES[key]}</span>
                </>
              ) : (
                <span className="survey-widget__acronym">{item.title.slice(0, 24)}</span>
              )}
              {score && <span className="survey-widget__score">{score}</span>}
              {item.description && (
                <p className="survey-widget__desc">{item.description}</p>
              )}
              {item.meta && (
                <span className="survey-widget__period">{item.meta}</span>
              )}
            </div>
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
            {item.meta && <span className="achievement-widget__meta">{item.meta}</span>}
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
            {item.meta && <span className="ucapan-widget__meta">{item.meta}</span>}
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className="ucapan-widget__arrow">
              <path d="M5 12h14M12 5l7 7-7 7" />
            </svg>
          </div>
        </a>
      ))}
    </div>
  );
}
