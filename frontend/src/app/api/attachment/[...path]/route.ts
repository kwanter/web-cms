/**
 * Same-origin streaming proxy for published attachment files (ADR-0006).
 *
 * pdf.js fetches PDF bytes via fetch/XHR, which requires same-origin or CORS —
 * storage files are served from the backend origin without CORS headers. This
 * route streams them from the backend origin with a strict allowlist:
 * only allowlisted attachment and media paths are proxied.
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

async function handle(
  request: Request,
  context: { params: Promise<{ path: string[] }> },
  method: "GET" | "HEAD",
): Promise<Response> {
  const { path } = await context.params;
  const joined = path.join("/");
  const requestUrl = new URL(request.url);
  const pdfPath = /\.pdf$/i.test(joined);
  const denied = (status: number) => new Response(null, {
    status,
    headers: { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" },
  });
  const upstreamError = () => pdfPath
    ? denied(502)
    : new Response("Upstream error", { status: 502 });

  if (joined.includes("..") || requestUrl.search || requestUrl.hash) {
    return pdfPath ? denied(400) : new Response("Bad request", { status: 400 });
  }
  if (!ATTACHMENT_PROXY_PATH_PATTERN.test(joined)) {
    return pdfPath ? denied(403) : new Response("Forbidden", { status: 403 });
  }

  const origin = upstreamOrigin();
  if (!origin) {
    return new Response("Server misconfigured", { status: 500 });
  }

  try {
    const range = request.headers.get("range");
    if (pdfPath && range !== null && !/^bytes=(?:\d+-\d*|-\d+)$/.test(range)) {
      return denied(400);
    }

    const upstreamUrl = `${origin}/storage/${joined}`;
    const upstream = pdfPath
      ? await fetch(upstreamUrl, {
        ...(method === "HEAD" ? { method: "HEAD" } : {}),
        ...(range ? { headers: { Range: range } } : {}),
        cache: "no-store",
        redirect: "manual",
      })
      : method === "HEAD"
        ? await fetch(upstreamUrl, { method: "HEAD", ...(range ? { headers: { Range: range } } : {}) })
        : range
          ? await fetch(upstreamUrl, { headers: { Range: range } })
          : await fetch(upstreamUrl);

    if (pdfPath && (upstream.status === 403 || upstream.status === 404)) {
      return denied(404);
    }
    if (pdfPath && upstream.status === 416) {
      const headers = new Headers({ "Cache-Control": "private, no-store" });
      const contentRange = upstream.headers.get("content-range");
      if (contentRange !== null) headers.set("Content-Range", contentRange);

      return new Response(null, { status: 416, headers });
    }
    if (!upstream.ok || (method === "GET" && !upstream.body)) {
      return upstreamError();
    }

    const upstreamIsPdf = upstream.headers.get("content-type")?.split(";", 1)[0].trim().toLowerCase() === "application/pdf";
    if (pdfPath && !upstreamIsPdf) {
      return denied(404);
    }

    // ADR-0008: pass through the upstream status (200/206) and the headers
    // players and pdf.js need for seeking; never fabricate ranges.
    const headers = new Headers({
      "Content-Type": upstream.headers.get("content-type") ?? "application/octet-stream",
      "Content-Disposition": pdfPath ? (upstream.headers.get("content-disposition") ?? "inline") : "inline",
    });
    if (pdfPath || upstreamIsPdf) headers.set("Cache-Control", "private, no-store");
    for (const name of ["Content-Length", "Accept-Ranges", "Content-Range"]) {
      const value = upstream.headers.get(name);
      if (value !== null) headers.set(name, value);
    }

    return new Response(method === "HEAD" ? null : upstream.body, { status: upstream.status, headers });
  } catch {
    return upstreamError();
  }
}

export async function GET(
  request: Request,
  context: { params: Promise<{ path: string[] }> },
): Promise<Response> {
  return handle(request, context, "GET");
}

export async function HEAD(
  request: Request,
  context: { params: Promise<{ path: string[] }> },
): Promise<Response> {
  return handle(request, context, "HEAD");
}
