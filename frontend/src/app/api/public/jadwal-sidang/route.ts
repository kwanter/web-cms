import { NextResponse } from "next/server";

import { getJadwalSidang } from "@/lib/cms-client";

/**
 * Allowlisted same-origin court-schedule proxy.
 *
 * Client widgets call this route; the handler performs the signed server
 * read. Not a generic path proxy — only the documented query keys are
 * accepted.
 */
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);

  const date = searchParams.get("date") ?? undefined;
  const keyword = searchParams.get("keyword") ?? undefined;
  const pageRaw = searchParams.get("page");
  const perPageRaw = searchParams.get("per_page");

  const page = pageRaw ? Number(pageRaw) : undefined;
  const per_page = perPageRaw ? Number(perPageRaw) : undefined;

  // date is YYYY-MM-DD when present.
  if (date !== undefined && !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return NextResponse.json({ error: "Invalid date" }, { status: 400 });
  }
  if (keyword !== undefined && keyword.length > 200) {
    return NextResponse.json({ error: "keyword too long" }, { status: 400 });
  }
  if (page !== undefined && (!Number.isInteger(page) || page < 1)) {
    return NextResponse.json({ error: "Invalid page" }, { status: 400 });
  }
  if (per_page !== undefined && (!Number.isInteger(per_page) || per_page < 1 || per_page > 100)) {
    return NextResponse.json({ error: "Invalid per_page" }, { status: 400 });
  }

  try {
    const schedules = await getJadwalSidang({
      date,
      keyword: keyword || undefined,
      page,
      per_page,
    });
    return NextResponse.json(schedules, {
      headers: {
        "Cache-Control": "private, no-store",
      },
    });
  } catch {
    return NextResponse.json(
      { error: "Unable to load schedules" },
      { status: 502 },
    );
  }
}
