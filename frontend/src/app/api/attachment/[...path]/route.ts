/**
 * Same-origin streaming proxy for published attachment files (ADR-0006).
 *
 * pdf.js fetches PDF bytes via fetch/XHR, which requires same-origin or CORS —
 * storage files are served from the backend origin without CORS headers. This
 * route streams them from the backend origin with a strict allowlist:
 * only `attachments/<safe-filename>` is ever proxied.
 */

import { getServerApiBase } from "@/lib/api-config";

const ALLOWED_PATH = /^attachments\/[A-Za-z0-9._-]+$/;

function upstreamOrigin(): string | null {
  try {
    return new URL(getServerApiBase()).origin;
  } catch {
    return null;
  }
}

export async function GET(
  request: Request,
  context: { params: Promise<{ path: string[] }> },
): Promise<Response> {
  const { path } = await context.params;
  const joined = path.join("/");
  const requestUrl = new URL(request.url);

  if (joined.includes("..") || requestUrl.search || requestUrl.hash) {
    return new Response("Bad request", { status: 400 });
  }
  if (!ALLOWED_PATH.test(joined)) {
    return new Response("Forbidden", { status: 403 });
  }

  const origin = upstreamOrigin();
  if (!origin) {
    return new Response("Server misconfigured", { status: 500 });
  }

  try {
    const upstream = await fetch(`${origin}/storage/${joined}`);
    if (!upstream.ok || !upstream.body) {
      return new Response("Upstream error", { status: 502 });
    }

    return new Response(upstream.body, {
      status: 200,
      headers: {
        "Content-Type": upstream.headers.get("content-type") ?? "application/octet-stream",
        "Content-Disposition": "inline",
      },
    });
  } catch {
    return new Response("Upstream error", { status: 502 });
  }
}
