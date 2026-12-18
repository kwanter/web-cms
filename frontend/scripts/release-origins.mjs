// Shared release-only URL validation. Never print raw environment values.
function invalid(key, reason) {
  const error = new Error(`${key} ${reason}`);
  error.key = key;
  return error;
}

export function isLoopbackHostname(hostname) {
  const host = hostname.replace(/^\[|\]$/g, "").toLowerCase().replace(/\.$/, "");
  if (/^(localhost\.?|127\..*|0\.0\.0\.0|::1|::)$/.test(host) || host.endsWith(".localhost")) return true;
  if (!host.startsWith("::ffff:")) return false;
  const mapped = host.slice("::ffff:".length);
  let bytes;
  if (mapped.includes(".")) bytes = mapped.split(".").map(Number);
  else {
    const groups = mapped.split(":");
    if (groups.length !== 2) return false;
    const high = Number.parseInt(groups[0], 16);
    const low = Number.parseInt(groups[1], 16);
    bytes = [(high >> 8) & 255, high & 255, (low >> 8) & 255, low & 255];
  }
  return bytes.length === 4 && (bytes[0] === 127 || bytes.every((byte) => byte === 0));
}

function parse(raw, key) {
  if (typeof raw !== "string" || !raw.trim() || /[\r\n]/.test(raw)) {
    throw invalid(key, "must be explicitly configured as an HTTPS URL");
  }
  let url;
  try { url = new URL(raw); } catch { throw invalid(key, "must be an absolute HTTPS URL"); }
  if (url.protocol !== "https:" || url.username || url.password || url.search || url.hash || isLoopbackHostname(url.hostname)) {
    throw invalid(key, "must use HTTPS on a non-loopback host without credentials, query, or fragment");
  }
  return url;
}

export function normalizeOrigin(raw, key) {
  const url = parse(raw, key);
  if (url.pathname !== "/") throw invalid(key, "must be an origin without a path");
  return url.origin;
}

export function normalizeBase(raw) {
  const key = "NEXT_PUBLIC_BACKEND_API_BASE_URL";
  const url = parse(raw, key);
  if (!url.pathname.replace(/\/+$/, "").endsWith("/api/v1")) {
    throw invalid(key, "must end with /api/v1, not /api/v1/public");
  }
  return `${url.origin}${url.pathname}`.replace(/\/+$/, "");
}

export function siteBaseDomain(publicHost, cmsHost) {
  if (cmsHost === publicHost || cmsHost.endsWith(`.${publicHost}`)) {
    return publicHost;
  }
  const labels = cmsHost.split(".");
  if (labels.length < 3) {
    return cmsHost;
  }
  const candidate = labels.slice(1).join(".");
  const candidateLabels = candidate.split(".");
  if (candidateLabels.length === 2 && candidateLabels[1].length === 2 && candidateLabels[0].length <= 3) {
    return cmsHost;
  }
  return candidate;
}

export function readReleaseOrigins(env) {
  const publicFrontendOrigin = normalizeOrigin(env.FRONTEND_URL, "FRONTEND_URL");
  const cmsFrontendOrigin = normalizeOrigin(env.CMS_FRONTEND_URL, "CMS_FRONTEND_URL");
  const base = normalizeBase(env.NEXT_PUBLIC_BACKEND_API_BASE_URL);
  const publicMediaOrigin = normalizeOrigin(env.NEXT_PUBLIC_PUBLIC_MEDIA_BASE_URL, "NEXT_PUBLIC_PUBLIC_MEDIA_BASE_URL");
  const publicKey = env.PRODUCTION_API_URL ? "PRODUCTION_API_URL" : "BACKEND_API_BASE_URL";
  const publicApi = parse(env[publicKey], publicKey);
  if (!publicApi.pathname.replace(/\/+$/, "").endsWith("/api/v1/public")) {
    throw invalid(publicKey, "must end with /api/v1/public");
  }
  const publicHost = new URL(publicFrontendOrigin).hostname;
  const cmsHost = new URL(cmsFrontendOrigin).hostname;
  const adminHost = new URL(base).hostname;
  const baseDomain = siteBaseDomain(publicHost, cmsHost);
  const suffix = `.${baseDomain}`;
  const cmsLabel = cmsHost.endsWith(suffix) ? cmsHost.slice(0, -suffix.length) : "";
  if (!cmsLabel || cmsLabel.includes(".") || publicHost === cmsHost || publicHost.endsWith(`.${cmsHost}`)) {
    throw invalid("CMS_FRONTEND_URL", "must isolate a single-level CMS host from FRONTEND_URL");
  }
  const expectedAdminHost = `${cmsLabel}-api.${baseDomain}`;
  if (
    adminHost !== expectedAdminHost
    || new URL(base).origin === publicApi.origin
    || adminHost === publicApi.hostname
    || adminHost === publicHost
  ) {
    throw invalid("NEXT_PUBLIC_BACKEND_API_BASE_URL", "must target the isolated single-level CMS API, never the public API");
  }
  const mediaHost = new URL(publicMediaOrigin).hostname;
  if (
    publicMediaOrigin !== publicApi.origin
    || mediaHost === cmsHost
    || mediaHost.endsWith(`.${cmsHost}`)
    || mediaHost === adminHost
    || mediaHost.endsWith(`.${adminHost}`)
  ) {
    throw invalid("NEXT_PUBLIC_PUBLIC_MEDIA_BASE_URL", "must match the public API origin outside the CMS cookie host family");
  }
  return { base, publicMediaOrigin, cmsFrontendOrigin, publicFrontendOrigin };
}
