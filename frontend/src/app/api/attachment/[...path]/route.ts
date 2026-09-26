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

const PREVIEW_PROOF_KEYS = new Set(["kind", "id", "expires", "signature"]);

/** Content types browsers can execute in the frontend origin when framed inline. */
const SCRIPT_EXECUTABLE_TYPES = new Set([
  "text/html",
  "application/xhtml+xml",
  "image/svg+xml",
  "text/xml",
  "application/xml",
  "text/javascript",
  "application/javascript",
  "application/ecmascript",
  "text/ecmascript",
]);

function previewProofQuery(searchParams: URLSearchParams): string | null {
  const entries = [...searchParams.entries()];
  if (entries.length !== PREVIEW_PROOF_KEYS.size) return null;

  const values = new Map<string, string>();
  for (const [key, value] of entries) {
    if (!PREVIEW_PROOF_KEYS.has(key) || value === "" || values.has(key)) return null;
    values.set(key, value);
  }

  const kind = values.get("kind");
  const id = values.get("id");
  const expires = values.get("expires");
  const signature = values.get("signature");
  if (
    (kind !== "posts" && kind !== "pages") ||
    !id || !/^[1-9]\d*$/.test(id) ||
    !expires || !/^[1-9]\d*$/.test(expires) || !Number.isSafeInteger(Number(expires)) ||
    !signature || !/^[a-f0-9]{64}$/.test(signature)
  ) {
    return null;
  }

  const forwarded = new URLSearchParams();
  for (const key of ["kind", "id", "expires", "signature"] as const) {
    const value = values.get(key);
    if (value === undefined) return null;
    forwarded.set(key, value);
  }

  return forwarded.toString();
}

/** A non-authorizing hint for known PDFs whose logical path lacks `.pdf`. */
function hasExactPdfHint(searchParams: URLSearchParams): boolean {
  const entries = [...searchParams.entries()];

  return entries.length === 1 && entries[0]?.[0] === "pdf" && entries[0][1] === "1";
}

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
  const containsPreviewProofKey = [...requestUrl.searchParams.keys()].some((key) => PREVIEW_PROOF_KEYS.has(key));
  const containsPdfHintKey = requestUrl.searchParams.has("pdf");
  const proofQuery = requestUrl.search ? previewProofQuery(requestUrl.searchParams) : null;
  const pdfHint = requestUrl.search ? hasExactPdfHint(requestUrl.searchParams) : false;
  const protectedPdf = pdfPath || proofQuery !== null || pdfHint;
  const denied = (status: number) => new Response(null, {
    status,
    headers: { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" },
  });
  const upstreamError = () => protectedPdf
    ? denied(502)
    : new Response("Upstream error", { status: 502 });

  if (joined.includes("..") || requestUrl.hash) {
    return pdfPath || containsPreviewProofKey || containsPdfHintKey
      ? denied(400)
      : new Response("Bad request", { status: 400 });
  }

  let forwardedProof = "";
  if (requestUrl.search) {
    if (proofQuery !== null) {
      forwardedProof = `?${proofQuery}`;
    } else if (!pdfHint) {
      return pdfPath || containsPreviewProofKey || containsPdfHintKey
        ? denied(400)
        : new Response("Bad request", { status: 400 });
    }
  }

  if (!ATTACHMENT_PROXY_PATH_PATTERN.test(joined)) {
    return protectedPdf ? denied(403) : new Response("Forbidden", { status: 403 });
  }

  const origin = upstreamOrigin();
  if (!origin) {
    return protectedPdf ? denied(500) : new Response("Server misconfigured", { status: 500 });
  }

  try {
    const range = request.headers.get("range");
    if (protectedPdf && range !== null && !/^bytes=(?:\d+-\d*|-\d+)$/.test(range)) {
      return denied(400);
    }

    const upstreamUrl = `${origin}/storage/${joined}${forwardedProof}`;
    const upstream = protectedPdf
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

    if (protectedPdf && (upstream.status === 403 || upstream.status === 404)) {
      return denied(404);
    }
    // 416 is a seek-recovery signal for native players and pdf.js alike —
    // preserve it (and its range headers) for every proxied response.
    if (upstream.status === 416) {
      const headers = new Headers({
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      });
      for (const name of ["Content-Range", "Accept-Ranges"]) {
        const value = upstream.headers.get(name);
        if (value !== null) headers.set(name, value);
      }

      return new Response(null, { status: 416, headers });
    }
    if (!upstream.ok || (method === "GET" && !upstream.body)) {
      return upstreamError();
    }

    const upstreamIsPdf = upstream.headers.get("content-type")?.split(";", 1)[0].trim().toLowerCase() === "application/pdf";
    if (protectedPdf && !upstreamIsPdf) {
      return denied(404);
    }

    const upstreamContentType = (upstream.headers.get("content-type") ?? "application/octet-stream")
      .split(";", 1)[0].trim().toLowerCase();
    if (!protectedPdf && SCRIPT_EXECUTABLE_TYPES.has(upstreamContentType)) {
      // An uploaded HTML/SVG under an allowlisted root must never render
      // inline in the frontend origin (T15 review).
      return denied(403);
    }

    // ADR-0008: pass through the upstream status (200/206) and the headers
    // players and pdf.js need for seeking; never fabricate ranges.
    const headers = new Headers({
      "Content-Type": upstream.headers.get("content-type") ?? "application/octet-stream",
      "Content-Disposition": protectedPdf ? (upstream.headers.get("content-disposition") ?? "inline") : "inline",
      "X-Content-Type-Options": "nosniff",
    });
    if (protectedPdf || upstreamIsPdf) headers.set("Cache-Control", "private, no-store");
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
