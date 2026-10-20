/**
 * Same-origin public health handler.
 *
 * The maintenance page must never ask the API directly from the browser: the
 * public browser has no business calling the API origin (and above all never
 * the nested CMS admin API — that origin is reserved for the credentialed
 * CMS session). Instead the browser asks THIS handler, which lives on the
 * public origin and probes the PUBLIC API server-side.
 *
 * The probe is advisory and fails OPEN: uncertainty (timeout, connection
 * refused, TLS failure, unparseable payload, missing configuration) is
 * reported as "unavailable" and is never treated as maintenance, so a
 * flapping backend can never take the public site down.
 *
 * The upstream is the server-only `BACKEND_API_BASE_URL` origin (the public
 * API). The browser never supplies the upstream — there is no query
 * parameter, header, or body that can redirect this probe.
 */

import { getBackendOrigin, isServerApiConfigured } from "@/lib/api-config";

/** Upstream probe budget. A slow backend must not hold the browser hostage. */
const HEALTH_TIMEOUT_MS = 5_000;

/**
 * - `ok`          — the API answered and is not in maintenance.
 * - `maintenance` — the API authoritatively reported maintenance.
 * - `error`       — the API answered with an unrelated (non-2xx) status.
 * - `unavailable` — the API could not be reached or its answer was unusable.
 */
export type PublicHealthStatus = "ok" | "maintenance" | "error" | "unavailable";

export type PublicHealthPayload = {
  status: PublicHealthStatus;
  maintenance: boolean;
};

async function probePublicApi(): Promise<PublicHealthStatus> {
  // Nothing to probe when the server API base is not configured.
  if (!isServerApiConfigured()) {
    return "unavailable";
  }

  let origin: string;
  try {
    origin = getBackendOrigin();
  } catch {
    return "unavailable";
  }

  try {
    const response = await fetch(`${origin}/api/v1/health`, {
      signal: AbortSignal.timeout(HEALTH_TIMEOUT_MS),
      cache: "no-store",
      redirect: "manual",
    });

    // Authoritative maintenance: Laravel's maintenance mode answers 503.
    if (response.status === 503) {
      return "maintenance";
    }

    if (response.status !== 200) {
      return "error";
    }

    let data: unknown;
    try {
      data = await response.json();
    } catch {
      return "unavailable";
    }

    if (data === null || typeof data !== "object" || Array.isArray(data)
      || !("maintenance" in data) || typeof data.maintenance !== "boolean") {
      return "unavailable";
    }

    return data.maintenance ? "maintenance" : "ok";
  } catch {
    // Timeout / connection / TLS failure — uncertainty is never maintenance.
    return "unavailable";
  }
}

export async function GET(): Promise<Response> {
  const status = await probePublicApi();
  const body: PublicHealthPayload = {
    status,
    maintenance: status === "maintenance",
  };

  return Response.json(body, {
    headers: {
      "Cache-Control": "no-store",
    },
  });
}
