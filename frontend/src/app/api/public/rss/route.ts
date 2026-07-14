import { NextResponse } from "next/server";

import { getRssFeed } from "@/lib/cms-client";

/**
 * Allowlisted same-origin RSS feed proxy.
 *
 * Client widgets call this route; the handler performs the signed server
 * read. Not a generic path proxy — only the documented query keys are
 * accepted.
 */
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);

  const source = searchParams.get("source") ?? undefined;
  const pageRaw = searchParams.get("page");
  const perPageRaw = searchParams.get("per_page");

  const page = pageRaw ? Number(pageRaw) : undefined;
  const per_page = perPageRaw ? Number(perPageRaw) : undefined;

  if (page !== undefined && (!Number.isFinite(page) || page < 1)) {
    return NextResponse.json({ error: "Invalid page" }, { status: 400 });
  }
  if (per_page !== undefined && (!Number.isFinite(per_page) || per_page < 1 || per_page > 50)) {
    return NextResponse.json({ error: "Invalid per_page" }, { status: 400 });
  }

  try {
    const feed = await getRssFeed({
      source: source || undefined,
      page,
      per_page,
    });
    return NextResponse.json(feed, {
      headers: {
        "Cache-Control": "private, no-store",
      },
    });
  } catch {
    return NextResponse.json(
      { error: "Unable to load RSS feed" },
      { status: 502 },
    );
  }
}
