/**
 * Same-origin streaming proxy for published attachment files (ADR-0006).
 *
 * pdf.js fetches PDF bytes via fetch/XHR, which requires same-origin or CORS —
 * storage files are served from the backend origin without CORS headers. This
 * route streams them from the backend origin with a strict allowlist:
 * only `attachments/<safe-filename>` is ever proxied.
 */

import { getServerApiBase } from "@/lib/api-config";
import { ATTACHMENT_PROXY_PATH_PATTERN } from "@/lib/attachment-proxy-allowlist";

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
  if (!ATTACHMENT_PROXY_PATH_PATTERN.test(joined)) {
    return new Response("Forbidden", { status: 403 });
  }

  const origin = upstreamOrigin();
  if (!origin) {
    return new Response("Server misconfigured", { status: 500 });
  }

  try {
    const range = request.headers.get("range");
    const upstreamUrl = `${origin}/storage/${joined}`;
    const upstream = range
      ? await fetch(upstreamUrl, { headers: { Range: range } })
      : await fetch(upstreamUrl);
    if (!upstream.ok || !upstream.body) {
      return new Response("Upstream error", { status: 502 });
    }

    // ADR-0008: pass through the upstream status (200/206) and the headers
    // players and pdf.js need for seeking; never fabricate ranges.
    const headers = new Headers({
      "Content-Type": upstream.headers.get("content-type") ?? "application/octet-stream",
      "Content-Disposition": "inline",
    });
    for (const name of ["Content-Length", "Accept-Ranges", "Content-Range"]) {
      const value = upstream.headers.get(name);
      if (value !== null) headers.set(name, value);
    }

    return new Response(upstream.body, { status: upstream.status, headers });
  } catch {
    return new Response("Upstream error", { status: 502 });
  }
}
