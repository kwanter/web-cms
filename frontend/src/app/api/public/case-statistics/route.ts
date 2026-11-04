import { NextResponse } from "next/server";

import { getCaseStatistics } from "@/lib/cms-client";
import {
  STATISTICS_YEARS_BACK,
  currentStatisticsYear,
  isAllowedStatisticsPeriod,
  isValidStatisticsPeriod,
} from "@/lib/statistics-period";

// SQL-equivalent of the homepage's `classification NOT LIKE '%lalu%lintas%'`:
// traffic criminal cases dominate the monthly volume and stay out of the
// statistics widgets, exactly like on the homepage.
const TRAFFIC_CLASSIFICATION_PATTERN = /lalu[\s\S]*lintas/i;

const UNSUPPORTED_QUERY_ERROR = "Parameter kueri tidak didukung.";
const PERIOD_REQUIRED_ERROR = "Periode wajib diisi dengan format YYYY-MM.";
const UPSTREAM_ERROR = "Gagal memuat statistik perkara. Coba beberapa saat lagi.";

function jsonError(error: string, status: number) {
  // Errors are dynamic too: no shared-cache or CDN may keep them.
  return NextResponse.json({ error }, { status, headers: { "Cache-Control": "no-store" } });
}

/**
 * Allowlisted same-origin case-statistics proxy.
 *
 * The browser widget calls this route with nothing but `period=YYYY-MM`; the
 * handler performs the signed server read through getCaseStatistics. The
 * query is strictly allowlisted — one `period`, no other keys — so callers
 * cannot smuggle `case_type` or array-style parameters past the parser, and
 * no arbitrary upstream URL is ever built from request input. Traffic-case
 * rows and rows outside the requested period are dropped before the
 * response leaves the server.
 */
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);

  const keys = [...searchParams.keys()];
  const periodValues = searchParams.getAll("period");

  if (keys.some((key) => key !== "period")) {
    return jsonError(UNSUPPORTED_QUERY_ERROR, 400);
  }
  if (periodValues.length > 1) {
    return jsonError(UNSUPPORTED_QUERY_ERROR, 400);
  }

  const period = periodValues[0] ?? "";
  if (!period) {
    return jsonError(PERIOD_REQUIRED_ERROR, 400);
  }
  if (!isValidStatisticsPeriod(period)) {
    return jsonError(PERIOD_REQUIRED_ERROR, 400);
  }
  if (!isAllowedStatisticsPeriod(period)) {
    const currentYear = currentStatisticsYear();
    return jsonError(
      `Periode harus dalam rentang ${currentYear - STATISTICS_YEARS_BACK} sampai ${currentYear}.`,
      400,
    );
  }

  try {
    const statistics = await getCaseStatistics(period);

    // Defense in depth: the signed client pins the period upstream, but a
    // misbehaving or mis-cached response must never surface rows from
    // another period under the requested one.
    const data = statistics.filter(
      (row) =>
        row.period === period && !TRAFFIC_CLASSIFICATION_PATTERN.test(row.classification),
    );

    return NextResponse.json(
      { data },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch {
    // Upstream transport, auth, or contract failures carry no detail to the
    // browser; logs already hold the sanitized category.
    return jsonError(UPSTREAM_ERROR, 502);
  }
}
