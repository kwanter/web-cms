"use client";

import dynamic from "next/dynamic";
import { startTransition, useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";

import { StatGrid } from "@/components/public/shared";
import { groupHighlightsByCaseType } from "@/lib/cms-mappers/shared";
import {
  STATISTICS_MONTHS_ID,
  currentStatisticsPeriod,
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

function resolveInitialView(
  groups: GroupedStats,
  currentPeriod: string,
): { view: StatisticsView; needsFetch: boolean } {
  const filtered = filterGroupsByPeriod(groups, currentPeriod);
  if (filtered.keys.length > 0) {
    return { view: { status: "ready", period: currentPeriod, groups: filtered }, needsFetch: false };
  }

  return { view: { status: "loading", period: currentPeriod }, needsFetch: true };
}

/**
 * A request that never settles (stalled connection, a proxy that drops the
 * response) would otherwise leave the panel on its loading placeholder with no
 * way back — the retry button only exists in the error state.
 */
const STATISTICS_TIMEOUT_MS = 15_000;

async function fetchCaseStatistics(period: string, signal: AbortSignal): Promise<ApiCaseStatistic[]> {
  const url = new URL("/api/public/case-statistics", window.location.origin);
  url.searchParams.set("period", period);

  // Own controller so the caller's abort and the deadline share one signal
  // without relying on AbortSignal.any (not available everywhere we ship).
  const controller = new AbortController();
  const abort = () => controller.abort();
  if (signal.aborted) controller.abort();
  signal.addEventListener("abort", abort, { once: true });
  const timer = setTimeout(abort, STATISTICS_TIMEOUT_MS);

  try {
    const response = await fetch(url.toString(), {
      signal: controller.signal,
      headers: { Accept: "application/json" },
      credentials: "same-origin",
    });
    if (!response.ok) throw new Error(`Statistik request failed: ${response.status}`);
    const payload = (await response.json()) as { data?: ApiCaseStatistic[] };
    if (!Array.isArray(payload.data)) throw new Error("Malformed statistics payload");
    return payload.data;
  } finally {
    clearTimeout(timer);
    signal.removeEventListener("abort", abort);
  }
}

function subscribeToPeriodChange(onChange: () => void) {
  window.addEventListener("focus", onChange);
  document.addEventListener("visibilitychange", onChange);
  return () => {
    window.removeEventListener("focus", onChange);
    document.removeEventListener("visibilitychange", onChange);
  };
}

export function HomeStatistics({
  groups,
  currentPeriod,
}: {
  groups: GroupedStats;
  /** Server-rendered WITA period; refreshed from the browser clock after hydration. */
  currentPeriod?: string;
}) {
  const initialPeriod = currentPeriod ?? currentStatisticsPeriod();
  const periodNow = useSyncExternalStore(subscribeToPeriodChange, currentStatisticsPeriod, () => initialPeriod);
  const yearNow = Number(periodNow.slice(0, 4));
  const [category, setCategory] = useState(() => {
    const initial = resolveInitialView(groups, initialPeriod).view;
    return initial.status === "ready" ? initial.groups.keys[0] ?? "" : "";
  });
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);
  // Guards against a stale response overwriting a newer one even where
  // AbortController support is missing.
  const requestSeq = useRef(0);
  const abortRef = useRef<AbortController | null>(null);
  const years = statisticsYearRange(yearNow);

  // The reader took over the period: from then on server props no longer
  // decide what is shown.
  const [manual, setManual] = useState(false);
  // A fetched view plus the props it was fetched for. `seq` ties it to the
  // request that produced it, so an aborted request (unmount, StrictMode's
  // double effect) re-arms instead of leaving the panel loading forever.
  const [fetched, setFetched] = useState<{
    seq: number;
    signature: string;
    view: StatisticsView;
  } | null>(null);

  // Resolved during render: the homepage is ISR-revalidated, so a fresh payload
  // can reach an already-mounted instance. Storing it in state at mount (the
  // old `boot`) meant the widget kept whatever it booted with and never fetched.
  const signature = `${periodNow}|${JSON.stringify(groups)}`;
  const serverResolved = resolveInitialView(groups, periodNow);
  const view: StatisticsView =
    fetched && (manual || fetched.signature === signature)
      ? fetched.view
      : serverResolved.view;

  const loadPeriod = useCallback((target: string, signatureKey: string) => {
    const seq = ++requestSeq.current;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setFetched({ seq, signature: signatureKey, view: { status: "loading", period: target } });
    fetchCaseStatistics(target, controller.signal)
      .then((rows) => {
        if (seq !== requestSeq.current) return;
        const next = groupHighlightsByCaseType(rows);
        setFetched({
          seq,
          signature: signatureKey,
          view:
            next.keys.length === 0
              ? { status: "empty", period: target }
              : { status: "ready", period: target, groups: next },
        });
      })
      .catch(() => {
        if (seq !== requestSeq.current) return;
        setFetched({ seq, signature: signatureKey, view: { status: "error", period: target } });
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
    if (manual) return;
    // Only the missing-payload case needs a request; a supplied payload is
    // adopted during render above.
    if (!serverResolved.needsFetch) return;
    // A view produced by the still-current request for these same props needs
    // nothing. The signature clause matters: a month rollover changes the props
    // without starting a request, so seq alone would strand the new period on
    // its loading placeholder.
    if (fetched && fetched.seq === requestSeq.current && fetched.signature === signature) return;
    startTransition(() => loadPeriod(periodNow, signature));
  }, [manual, serverResolved.needsFetch, fetched, signature, periodNow, loadPeriod]);

  const month = Number(view.period.slice(5, 7));
  const year = Number(view.period.slice(0, 4));
  const periodLabel = `${STATISTICS_MONTHS_ID[month - 1] ?? ""} ${year}`;
  const activeKeys = view.status === "ready" ? view.groups.keys : [];
  // `category` is the reader's preference; the rendered category is derived, so
  // a refreshed payload never leaves the panel pointing at a case type it no
  // longer has.
  const activeCategory = activeKeys.includes(category) ? category : activeKeys[0] ?? "";
  const activeIndex = Math.max(0, activeKeys.indexOf(activeCategory));

  function changeMonth(nextMonth: number) {
    setManual(true);
    loadPeriod(`${year}-${String(nextMonth).padStart(2, "0")}`, signature);
  }

  function changeYear(nextYear: number) {
    setManual(true);
    loadPeriod(`${nextYear}-${String(month).padStart(2, "0")}`, signature);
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
                    aria-selected={key === activeCategory}
                    aria-controls="stat-panel"
                    tabIndex={key === activeCategory ? 0 : -1}
                    className={`stat-section__tab ${key === activeCategory ? "stat-section__tab--active" : ""}`}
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
          <button type="button" onClick={() => loadPeriod(view.period, signature)}>Coba Lagi</button>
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
            aria-labelledby={view.groups.keys.length > 1 ? `stat-tab-${activeCategory}` : undefined}
          >
            <StatGrid items={primaryTiles(view.groups, activeCategory)} />
            <CaseStatisticsChart data={chartSeries(view.groups, activeCategory)} />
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
