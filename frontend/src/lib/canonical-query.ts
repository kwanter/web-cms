/**
 * Deterministic RFC 3986 query canonicalization for build-v1 signatures.
 * Must stay byte-identical to PHP App\Support\ApiSignature\CanonicalQuery.
 *
 * Steps (language-neutral):
 * 1. ordered raw pairs without collapsing duplicates
 * 2. UTF-8 percent-decode, reject malformed encoding
 * 3. RFC 3986 re-encode (%20, uppercase hex)
 * 4. empty values as key=
 * 5. sort by encoded key then encoded value
 * 6. join with &
 * 7. empty string when no query
 */

export class MalformedQueryError extends Error {
  constructor(message = "malformed_percent_encoding") {
    super(message);
    this.name = "MalformedQueryError";
  }
}

const UNRESERVED = /[A-Za-z0-9\-._~]/;

/**
 * RFC 3986 encode that correctly handles non-BMP code points by walking
 * code points, not UTF-16 code units.
 */
export function rfc3986EncodeUtf8(value: string): string {
  let result = "";
  for (const char of value) {
    if (UNRESERVED.test(char)) {
      result += char;
      continue;
    }
    const bytes = new TextEncoder().encode(char);
    for (const b of bytes) {
      result += `%${b.toString(16).toUpperCase().padStart(2, "0")}`;
    }
  }
  return result;
}

function percentDecode(value: string): string {
  // Reject any % not followed by two hex digits.
  if (/%(?![0-9A-Fa-f]{2})/.test(value)) {
    throw new MalformedQueryError("malformed_percent_encoding");
  }
  // Treat '+' as a literal plus (never space).
  const plusSafe = value.replace(/\+/g, "%2B");
  try {
    return decodeURIComponent(plusSafe);
  } catch {
    throw new MalformedQueryError("malformed_percent_encoding");
  }
}

/**
 * Canonicalize a raw query string (without leading '?').
 * @throws {MalformedQueryError}
 */
export function canonicalizeQuery(rawQuery: string | null | undefined): string {
  if (rawQuery == null || rawQuery === "") {
    return "";
  }
  let raw = rawQuery;
  if (raw.startsWith("?")) {
    raw = raw.slice(1);
  }
  if (raw === "") {
    return "";
  }

  const pairs: Array<[string, string]> = [];
  for (const segment of raw.split("&")) {
    if (segment === "") {
      pairs.push(["", ""]);
      continue;
    }
    const eq = segment.indexOf("=");
    const rawKey = eq === -1 ? segment : segment.slice(0, eq);
    const rawValue = eq === -1 ? "" : segment.slice(eq + 1);
    pairs.push([percentDecode(rawKey), percentDecode(rawValue)]);
  }

  const encoded = pairs.map(
    ([k, v]) =>
      [rfc3986EncodeUtf8(k), rfc3986EncodeUtf8(v)] as [string, string],
  );

  encoded.sort((a, b) => {
    const keyCmp = a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0;
    if (keyCmp !== 0) return keyCmp;
    return a[1] < b[1] ? -1 : a[1] > b[1] ? 1 : 0;
  });

  return encoded.map(([k, v]) => `${k}=${v}`).join("&");
}

/**
 * Build a raw query string from ordered key/value pairs without collapsing
 * duplicates. Empty values become `key=`. Used by the transport when signing
 * build-v1 requests from a query object while preserving insertion order for
 * multi-value keys provided as arrays.
 */
export function rawQueryFromPairs(
  pairs: Array<[string, string]>,
): string {
  return pairs
    .map(([k, v]) => `${rfc3986EncodeUtf8(k)}=${rfc3986EncodeUtf8(v)}`)
    .join("&");
}
