"use client";

import dynamic from "next/dynamic";
import { startTransition, useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";

import { StatGrid } from "@/components/public/shared";
import { groupHighlightsByCaseType } from "@/lib/cms-mappers/shared";
import {
  STATISTICS_MONTHS_ID,
  currentStatisticsPeriod,
  currentStatisticsYear,
  isValidStatisticsPeriod,
  statisticsYearRange,
} from "@/lib/statistics-period";

import type {
  ApiCaseStatistic,
  ChartDatum,
  GroupedStats,
  StatItem,
} from "@/lib/cms-types";

import "./home-statistics.css";

const CaseStatisticsChart = dynamic(
  () => import("@/components/case-statistics-chart").then((m) => ({ default: m.CaseStatisticsChart })),
  { loading: () => <div className="chart-loading" role="status" aria-live="polite">Memuat grafik statistik…</div>, ssr: false },
);

function categoryLabel(category: string | null | undefined) {
  switch (category) {
    case "pidana": return "Pidana";
    case "perdata": return "Perdata";
    case "hukum": return "Hukum";
    default: return category ?? "—";
  }
}

type CaseTypeMetric = {
  sisa_bulan_lalu: number;
  perkara_masuk: number;
  putus: number;
  minutasi: number;
  belum_minutasi: number;
  sisa: number;
};

function sumMetrics(items: GroupedStats["stats"][string]): CaseTypeMetric {
  return items.reduce(
    (acc, s) => ({
      sisa_bulan_lalu: acc.sisa_bulan_lalu + s.sisa_bulan_lalu,
      perkara_masuk: acc.perkara_masuk + s.perkara_masuk,
      putus: acc.putus + s.putus,
      minutasi: acc.minutasi + s.minutasi,
      belum_minutasi: acc.belum_minutasi + s.belum_minutasi,
      sisa: acc.sisa + s.sisa,
    }),
    { sisa_bulan_lalu: 0, perkara_masuk: 0, putus: 0, minutasi: 0, belum_minutasi: 0, sisa: 0 },
  );
}

type StatisticsView =
  | { status: "ready"; period: string; groups: GroupedStats }
  | { status: "empty"; period: string }
  | { status: "loading"; period: string }
  | { status: "error"; period: string };

function firstSsrPeriod(groups: GroupedStats): string | null {
  for (const key of groups.keys) {
    const item = groups.stats[key]?.[0];
    if (item?.period) return item.period;
  }
  return null;
}

/** Keeps the SSR figures and the shown period honest: homepage highlights can
 * mix periods, so anything not belonging to the displayed period is dropped. */
function filterGroupsByPeriod(groups: GroupedStats, period: string): GroupedStats {
  const stats: Record<string, ApiCaseStatistic[]> = {};
  for (const key of groups.keys) {
    const rows = (groups.stats[key] ?? []).filter((item) => item.period === period);
    if (rows.length > 0) stats[key] = rows;
  }
  return { keys: Object.keys(stats), stats };
}

/** Resolves the initial period and view from SSR data only. A valid
 * `active_case_period` (or, failing that, the SSR rows' own period) renders
 * the existing homepage numbers without a client fetch; SSR rows that never
 * reach that period surface as explicit no-data instead of being relabelled.
 * Without any identifiable period the widget falls back to the current
 * period and fetches it. */
function resolveInitialView(
  groups: GroupedStats,
  settings: Record<string, unknown>,
  years: number[],
  currentPeriod: string,
): { view: StatisticsView; needsFetch: boolean } {
  const allowed = (period: unknown): period is string =>
    typeof period === "string" && isValidStatisticsPeriod(period) && years.includes(Number(period.slice(0, 4)));

  const configured = settings.active_case_period;
  const candidate = allowed(configured) ? configured : firstSsrPeriod(groups);

  if (allowed(candidate)) {
    const filtered = filterGroupsByPeriod(groups, candidate);
    return {
      view: filtered.keys.length > 0
        ? { status: "ready", period: candidate, groups: filtered }
        : { status: "empty", period: candidate },
      needsFetch: false,
    };
  }

  return { view: { status: "loading", period: currentPeriod }, needsFetch: true };
}

async function fetchCaseStatistics(period: string, signal: AbortSignal): Promise<ApiCaseStatistic[]> {
  const url = new URL("/api/public/case-statistics", window.location.origin);
  url.searchParams.set("period", period);
  const response = await fetch(url.toString(), {
    signal,
    headers: { Accept: "application/json" },
    credentials: "same-origin",
  });
  if (!response.ok) throw new Error(`Statistik request failed: ${response.status}`);
  const payload = (await response.json()) as { data?: ApiCaseStatistic[] };
  if (!Array.isArray(payload.data)) throw new Error("Malformed statistics payload");
  return payload.data;
}

function subscribeToYearChange(onChange: () => void) {
  window.addEventListener("focus", onChange);
  document.addEventListener("visibilitychange", onChange);
  return () => {
    window.removeEventListener("focus", onChange);
    document.removeEventListener("visibilitychange", onChange);
  };
}

export function HomeStatistics({
  groups,
  settings,
  currentYear,
  currentPeriod,
}: {
  groups: GroupedStats;
  /** Public site settings; `active_case_period` names the homepage period. */
  settings: Record<string, unknown>;
  /** Current year in the court timezone, computed on the server so the
   * prerendered markup is stable; the widget refreshes it after mount
   * (Asia/Makassar default when omitted). */
  currentYear?: number;
  /** Current "YYYY-MM" period, computed on the server like `currentYear`
   * (Asia/Makassar default when omitted). */
  currentPeriod?: string;
}) {
  const initialYear = currentYear ?? currentStatisticsYear();
  const yearNow = useSyncExternalStore(subscribeToYearChange, currentStatisticsYear, () => initialYear);
  const [boot] = useState(() => resolveInitialView(groups, settings, statisticsYearRange(initialYear), currentPeriod ?? currentStatisticsPeriod()));
  const [view, setView] = useState<StatisticsView>(boot.view);
  const [category, setCategory] = useState(() => (boot.view.status === "ready" ? boot.view.groups.keys[0] ?? "" : ""));
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);
  // Guards against a stale response overwriting a newer one even where
  // AbortController support is missing.
  const requestSeq = useRef(0);
  const abortRef = useRef<AbortController | null>(null);
  const years = statisticsYearRange(yearNow);

  const loadPeriod = useCallback((target: string) => {
    const seq = ++requestSeq.current;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setView({ status: "loading", period: target });
    fetchCaseStatistics(target, controller.signal)
      .then((rows) => {
        if (seq !== requestSeq.current) return;
        const next = groupHighlightsByCaseType(rows);
        if (next.keys.length === 0) {
          setView({ status: "empty", period: target });
          return;
        }
        setView({ status: "ready", period: target, groups: next });
        // Keep the reader's category when the new period still has it;
        // otherwise fall back to the first one instead of an empty panel.
        setCategory((prev) => (next.keys.includes(prev) ? prev : next.keys[0]));
      })
      .catch(() => {
        if (seq !== requestSeq.current) return;
        setView({ status: "error", period: target });
      });
  }, []);

  // Unmount-only cleanup: invalidate the in-flight request exactly once so a
  // late response can never touch state (seq guard works even where
  // AbortController support is missing).
  useEffect(() => {
    return () => {
      requestSeq.current += 1;
      abortRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    const inWindow = isValidStatisticsPeriod(boot.view.period)
      && statisticsYearRange(yearNow).includes(Number(boot.view.period.slice(0, 4)));
    if (!inWindow || boot.needsFetch) {
      startTransition(() => loadPeriod(currentStatisticsPeriod()));
    }
  }, [boot, loadPeriod, yearNow]);

  const month = Number(view.period.slice(5, 7));
  const year = Number(view.period.slice(0, 4));
  const periodLabel = `${STATISTICS_MONTHS_ID[month - 1] ?? ""} ${year}`;
  const activeKeys = view.status === "ready" ? view.groups.keys : [];
  const activeIndex = Math.max(0, activeKeys.indexOf(category));

  function changeMonth(nextMonth: number) {
    loadPeriod(`${year}-${String(nextMonth).padStart(2, "0")}`);
  }

  function changeYear(nextYear: number) {
    loadPeriod(`${nextYear}-${String(month).padStart(2, "0")}`);
  }

  function handleTablistKeyDown(e: React.KeyboardEvent<HTMLDivElement>) {
    const keys = activeKeys;
    if (!keys.length || !["ArrowLeft", "ArrowRight", "Home", "End"].includes(e.key)) return;
    e.preventDefault();
    let next = activeIndex;
    if (e.key === "ArrowRight") next = (activeIndex + 1) % keys.length;
    else if (e.key === "ArrowLeft") next = (activeIndex - 1 + keys.length) % keys.length;
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = keys.length - 1;
    setCategory(keys[next] ?? "");
    tabRefs.current[next]?.focus();
  }

  return (
    <div className="home-statistics">
          {view.status === "ready" && view.groups.keys.length > 1 && (
            <div className="stat-section__tabs" role="tablist" aria-label="Kategori perkara" onKeyDown={handleTablistKeyDown}>
              {view.groups.keys.map((key, i) => {
                const t = sumMetrics(view.groups.stats[key] ?? []);
                return (
                  <button
                    key={key}
                    ref={(el) => { tabRefs.current[i] = el; }}
                    type="button"
                    role="tab"
                    id={`stat-tab-${key}`}
                    aria-selected={key === category}
                    aria-controls="stat-panel"
                    tabIndex={key === category ? 0 : -1}
                    className={`stat-section__tab ${key === category ? "stat-section__tab--active" : ""}`}
                    onClick={() => setCategory(key)}
                  >
                    {categoryLabel(key)}
                    <span className="stat-section__tab-count">{t.perkara_masuk} masuk</span>
                  </button>
                );
              })}
            </div>
          )}
      <div className="home-statistics__filters">
        <label className="home-statistics__field" htmlFor="home-statistics-month">
          <span>Bulan</span>
          <select
            id="home-statistics-month"
            value={month}
            onChange={(e) => changeMonth(Number(e.target.value))}
          >
            {STATISTICS_MONTHS_ID.map((label, index) => (
              <option key={label} value={index + 1}>{label}</option>
            ))}
          </select>
        </label>
        <label className="home-statistics__field" htmlFor="home-statistics-year">
          <span>Tahun</span>
          <select
            id="home-statistics-year"
            value={year}
            onChange={(e) => changeYear(Number(e.target.value))}
          >
            {years.map((option) => (
              <option key={option} value={option}>{option}</option>
            ))}
          </select>
        </label>
        <p className="home-statistics__period">Periode: {periodLabel}</p>
      </div>

      {view.status === "loading" ? (
        <p className="home-statistics__message" role="status">Memuat statistik perkara…</p>
      ) : view.status === "error" ? (
        <div className="home-statistics__message" role="alert">
          <p>Gagal memuat statistik perkara.</p>
          <button type="button" onClick={() => loadPeriod(view.period)}>Coba Lagi</button>
        </div>
      ) : view.status === "empty" ? (
        <p className="home-statistics__message" role="status">
          Belum ada data statistik perkara untuk periode ini.
        </p>
      ) : (
        <>
          <div
            role={view.groups.keys.length > 1 ? "tabpanel" : undefined}
            id="stat-panel"
            aria-labelledby={view.groups.keys.length > 1 ? `stat-tab-${category}` : undefined}
          >
            <StatGrid items={primaryTiles(view.groups, category)} />
            <CaseStatisticsChart data={chartSeries(view.groups, category)} />
          </div>
        </>
      )}
    </div>
  );
}

/** Primary ledger tiles; zero-valued entries stay hidden except Sisa and
 * Belum Diminutasi, which are always meaningful. */
function primaryTiles(groups: GroupedStats, category: string): StatItem[] {
  const totals = sumMetrics(groups.stats[category] ?? []);
  return [
    { label: "Sisa Bulan Lalu", value: String(totals.sisa_bulan_lalu), helper: "" },
    { label: "Masuk", value: String(totals.perkara_masuk), helper: "" },
    { label: "Putus", value: String(totals.putus), helper: "" },
    { label: "Minutasi", value: String(totals.minutasi), helper: "" },
    { label: "Belum Diminutasi", value: String(totals.belum_minutasi), helper: "" },
    { label: "Sisa", value: String(totals.sisa), helper: "" },
  ].filter((k) => k.value !== "0" || k.label === "Sisa" || k.label === "Belum Diminutasi");
}

/** Aggregate ledger bars — one per case-stage metric, mirroring the tiles. */
function chartSeries(groups: GroupedStats, category: string): ChartDatum[] {
  const totals = sumMetrics(groups.stats[category] ?? []);
  return [
    { label: "Sisa Bulan Lalu", value: totals.sisa_bulan_lalu, helper: "" },
    { label: "Masuk", value: totals.perkara_masuk, helper: "" },
    { label: "Putus", value: totals.putus, helper: "" },
    { label: "Minutasi", value: totals.minutasi, helper: "" },
    { label: "Belum Diminutasi", value: totals.belum_minutasi, helper: "" },
    { label: "Sisa", value: totals.sisa, helper: "" },
  ];
}
