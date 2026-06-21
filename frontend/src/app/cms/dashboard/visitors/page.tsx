"use client";

import { useEffect, useState } from "react";

import {
  getVisitorBreakdown,
  getVisitorOverview,
  getVisitorRange,
  type VisitorBreakdownRow,
  type VisitorOverview,
} from "@/lib/cms-admin-client";

const MONTH_NAMES = [
  "Januari", "Februari", "Maret", "April", "Mei", "Juni",
  "Juli", "Agustus", "September", "Oktober", "November", "Desember",
];

const MONTH_PREFIX = ["01","02","03","04","05","06","07","08","09","10","11","12"];

export default function VisitorAnalyticsPage() {
  const [overview, setOverview] = useState<VisitorOverview | null>(null);
  const [overviewLoading, setOverviewLoading] = useState(true);

  const [breakdown, setBreakdown] = useState<VisitorBreakdownRow[]>([]);
  const [breakdownLoading, setBreakdownLoading] = useState(true);

  const [rangeResult, setRangeResult] = useState<{ unique_visitors: number; total_visits: number } | null>(null);
  const [rangeLoading, setRangeLoading] = useState(false);

  const today = new Date();
  const [group, setGroup] = useState<"daily" | "monthly">("daily");
  const [year, setYear] = useState(today.getFullYear());
  const [month, setMonth] = useState(today.getMonth() + 1);

  const [rangeFrom, setRangeFrom] = useState("");
  const [rangeTo, setRangeTo] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    getVisitorOverview()
      .then(setOverview)
      .catch((err) => setError(err.message))
      .finally(() => setOverviewLoading(false));
  }, []);

  useEffect(() => {
    let cancelled = false;
    const monthParam = group === "daily" ? month : undefined;
    getVisitorBreakdown(group, year, monthParam)
      .then((res) => { if (!cancelled) { setBreakdown(res.data); } })
      .catch((err) => { if (!cancelled) { setError(err.message); } })
      .finally(() => { if (!cancelled) { setBreakdownLoading(false); } });
    return () => { cancelled = true; };
  }, [group, year, month]);

  function handleRangeQuery(e: React.FormEvent) {
    e.preventDefault();
    if (!rangeFrom || !rangeTo) return;
    setRangeLoading(true);
    setError(null);
    getVisitorRange(rangeFrom, rangeTo)
      .then((res) => setRangeResult({ unique_visitors: res.unique_visitors, total_visits: res.total_visits }))
      .catch((err) => setError(err.message))
      .finally(() => setRangeLoading(false));
  }

  const maxVal = breakdown.length > 0 ? Math.max(...breakdown.map((r) => r.value), 1) : 1;
  const yearOptions: number[] = [];
  for (let y = today.getFullYear(); y >= 2020; y--) yearOptions.push(y);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Statistik Pengunjung</h1>
        <p className="text-sm text-muted-foreground">Ringkasan dan analisis pengunjung situs</p>
      </div>

      {error && (
        <div className="rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {/* Overview cards */}
      <div className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-5">
        {overviewLoading ? (
          <p className="text-sm text-muted-foreground">Memuat...</p>
        ) : overview ? (
          <>
            <OverviewCard label="Hari ini" value={overview.today} />
            <OverviewCard label="Minggu ini" value={overview.week} />
            <OverviewCard label="Bulan ini" value={overview.month} />
            <OverviewCard label="Tahun ini" value={overview.year} />
            <OverviewCard label="Total" value={overview.total} highlight />
          </>
        ) : null}
      </div>

      {/* Custom range query */}
      <div className="rounded-lg border p-4">
        <h2 className="mb-3 text-lg font-semibold">Query Rentang Tanggal</h2>
        <form onSubmit={handleRangeQuery} className="flex flex-wrap items-end gap-3">
          <div>
            <label className="mb-1 block text-xs font-medium text-muted-foreground">Dari</label>
            <input
              type="date"
              value={rangeFrom}
              onChange={(e) => setRangeFrom(e.target.value)}
              required
              className="rounded-md border px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-muted-foreground">Sampai</label>
            <input
              type="date"
              value={rangeTo}
              onChange={(e) => setRangeTo(e.target.value)}
              required
              className="rounded-md border px-3 py-2 text-sm"
            />
          </div>
          <button
            type="submit"
            disabled={rangeLoading}
            className="rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground disabled:opacity-50"
          >
            {rangeLoading ? "Memuat..." : "Cari"}
          </button>
        </form>
        {rangeResult && (
          <div className="mt-4 grid grid-cols-2 gap-4">
            <div className="rounded-md bg-muted/50 p-3">
              <p className="text-xs text-muted-foreground">Pengunjung Unik</p>
              <p className="text-2xl font-bold">{rangeResult.unique_visitors.toLocaleString("id-ID")}</p>
            </div>
            <div className="rounded-md bg-muted/50 p-3">
              <p className="text-xs text-muted-foreground">Total Kunjungan</p>
              <p className="text-2xl font-bold">{rangeResult.total_visits.toLocaleString("id-ID")}</p>
            </div>
          </div>
        )}
      </div>

      {/* Breakdown chart */}
      <div className="rounded-lg border p-4">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-semibold">Grafik Pengunjung</h2>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={group}
              onChange={(e) => setGroup(e.target.value as "daily" | "monthly")}
              className="rounded-md border px-3 py-1.5 text-sm"
            >
              <option value="daily">Harian</option>
              <option value="monthly">Bulanan</option>
            </select>
            <select
              value={year}
              onChange={(e) => setYear(Number(e.target.value))}
              className="rounded-md border px-3 py-1.5 text-sm"
            >
              {yearOptions.map((y) => (
                <option key={y} value={y}>{y}</option>
              ))}
            </select>
            {group === "daily" && (
              <select
                value={month}
                onChange={(e) => setMonth(Number(e.target.value))}
                className="rounded-md border px-3 py-1.5 text-sm"
              >
                {MONTH_NAMES.map((name, i) => (
                  <option key={MONTH_PREFIX[i]} value={i + 1}>{name}</option>
                ))}
              </select>
            )}
          </div>
        </div>

        {breakdownLoading ? (
          <p className="text-sm text-muted-foreground">Memuat grafik...</p>
        ) : breakdown.length === 0 ? (
          <p className="text-sm text-muted-foreground">Tidak ada data untuk periode ini.</p>
        ) : (
          <div className="space-y-1.5" style={{ maxHeight: "400px", overflowY: "auto" }}>
            {breakdown.map((row, i) => {
              const label = group === "monthly"
                ? MONTH_NAMES[Number(row.label) - 1] ?? row.label
                : row.label;
              return (
                <div key={i} className="flex items-center gap-3">
                  <span className="w-28 shrink-0 text-xs text-muted-foreground">
                    {label}
                  </span>
                  <div className="relative flex-1">
                    <div
                      className="h-7 rounded bg-primary/80"
                      style={{ width: `${Math.max((row.value / maxVal) * 100, 2)}%` }}
                    />
                  </div>
                  <span className="w-12 shrink-0 text-right text-xs font-medium tabular-nums">
                    {row.value}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

function OverviewCard({
  label,
  value,
  highlight,
}: {
  label: string;
  value: number;
  highlight?: boolean;
}) {
  return (
    <div
      className={`rounded-lg border p-4 ${highlight ? "border-primary bg-primary/5" : ""}`}
    >
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="text-2xl font-bold tabular-nums">
        {value.toLocaleString("id-ID")}
      </p>
    </div>
  );
}
