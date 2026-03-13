import { NextResponse } from "next/server";

import { trackVisitor } from "@/lib/cms-client";

export async function POST(request: Request) {
  try {
    const payload = (await request.json()) as {
      path?: string;
      referer?: string;
    };

    if (!payload.path) {
      return NextResponse.json({ error: "Missing path" }, { status: 400 });
    }

    await trackVisitor(payload.path, payload.referer);

    return NextResponse.json({ status: "recorded" }, { status: 202 });
  } catch (error) {
    console.error("Visitor proxy failed", error);

    return NextResponse.json({ error: "Unable to track visitor" }, { status: 502 });
  }
}
