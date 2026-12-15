import crypto from "node:crypto";
import http from "node:http";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { canonicalizeQuery } from "@/lib/canonical-query";
import {
  ApiAuthError,
  ApiContractError,
  ApiPayloadError,
  ApiRequestError,
  ApiServerError,
  ApiThrottledError,
  ApiTransportError,
  buildRuntimeCanonicalString,
  hashBody,
  signedCmsRequest,
  signedCmsRequestWithRetry,
  LOGICAL_REQUEST_BUDGET_MS,
} from "@/lib/cms-transport";

const SECRET = "super-secret-value-xyz";

interface StubRequest {
  method: string;
  url: string;
  headers: http.IncomingHttpHeaders;
  body: string;
}

interface StubResponse {
  status: number;
  headers?: Record<string, string>;
  body?: string;
  /** Delay full response by this many ms (used for timeout tests). */
  delayMs?: number;
  /**
   * When set, write the body in chunks with this inter-chunk delay (ms).
   * Proves the wall-clock timer fires even when the socket keeps receiving
   * data (a socket idle timeout would keep resetting).
   */
  trickleChunkDelayMs?: number;
}

interface Stub {
  port: number;
  requests: StubRequest[];
  close: () => Promise<void>;
}

const stubs: Stub[] = [];

function startStub(handler: (req: StubRequest) => StubResponse | Promise<StubResponse>): Promise<Stub> {
  const requests: StubRequest[] = [];
  const server = http.createServer(async (req, res) => {
    const chunks: Buffer[] = [];
    for await (const chunk of req) chunks.push(chunk as Buffer);
    const body = Buffer.concat(chunks).toString("utf8");
    const rec: StubRequest = {
      method: req.method ?? "GET",
      url: req.url ?? "/",
      headers: req.headers,
      body,
    };
    requests.push(rec);
    let resp: StubResponse;
    try {
      resp = await handler(rec);
    } catch {
      res.writeHead(500);
      res.end();
      return;
    }
    if (resp.trickleChunkDelayMs && resp.body) {
      // Slow trickle: write headers immediately, then body in small chunks
      // with delays so a socket idle timeout would never fire.
      try {
        res.writeHead(resp.status, resp.headers ?? {});
      } catch {
        return;
      }
      const body = resp.body;
      const chunkSize = Math.max(1, Math.floor(body.length / 4));
      let offset = 0;
      const writeNext = () => {
        if (offset >= body.length) {
          try {
            res.end();
          } catch {
            // ignore
          }
          return;
        }
        const chunk = body.slice(offset, offset + chunkSize);
        offset += chunkSize;
        try {
          res.write(chunk);
        } catch {
          return;
        }
        setTimeout(writeNext, resp.trickleChunkDelayMs);
      };
      setTimeout(writeNext, resp.trickleChunkDelayMs);
    } else if (resp.delayMs) {
      setTimeout(() => {
        try {
          res.writeHead(resp.status, resp.headers ?? {});
          res.end(resp.body ?? "");
        } catch {
          // client may have gone away
        }
      }, resp.delayMs);
    } else {
      try {
        res.writeHead(resp.status, resp.headers ?? {});
        res.end(resp.body ?? "");
      } catch {
        // ignore write-after-close
      }
    }
  });

  return new Promise<Stub>((resolve) => {
    server.listen(0, "127.0.0.1", () => {
      const port = (server.address() as { port: number }).port;
      const stub: Stub = {
        port,
        requests,
        close: () =>
          new Promise<void>((r) => server.close(() => r())),
      };
      stubs.push(stub);
      resolve(stub);
    });
  });
}

/** Mirrors backend ValidateApiSignature.php for the legacy runtime protocol. */
function expectedSignature(rec: StubRequest, secret: string): string {
  const ts = String(rec.headers["x-api-timestamp"] ?? "");
  const method = rec.method.toUpperCase();
  const [reqPath, rawQuery = ""] = rec.url.split("?");
  const canonicalQuery = canonicalizeQuery(rawQuery);
  const bodyHash = crypto.createHash("sha256").update(rec.body).digest("hex");
  return crypto
    .createHmac("sha256", secret)
    .update([ts, method, reqPath, canonicalQuery, bodyHash].join("."))
    .digest("hex");
}

function envFor(stub: Stub) {
  process.env.BACKEND_API_BASE_URL = `http://127.0.0.1:${stub.port}/api/v1/public`;
  process.env.BACKEND_API_SHARED_SECRET = SECRET;
}

const ORIGINAL_ENV: Record<string, string | undefined> = {};
const ENV_KEYS = ["BACKEND_API_BASE_URL", "BACKEND_API_SHARED_SECRET", "BACKEND_API_RESOLVE"];

beforeEach(() => {
  for (const k of ENV_KEYS) ORIGINAL_ENV[k] = process.env[k];
});

afterEach(async () => {
  for (const k of ENV_KEYS) {
    if (ORIGINAL_ENV[k] === undefined) delete process.env[k];
    else process.env[k] = ORIGINAL_ENV[k];
  }
  while (stubs.length) {
    const s = stubs.pop()!;
    await s.close();
  }
  vi.unstubAllGlobals();
});

describe("legacy runtime canonical string", () => {
  it("joins timestamp.METHOD.path.canonicalQuery.bodyHash with dots", () => {
    expect(
      buildRuntimeCanonicalString(
        "1000",
        "get",
        "/api/v1/public/navigation",
        "",
        "abc",
      ),
    ).toBe("1000.GET./api/v1/public/navigation..abc");

    expect(
      buildRuntimeCanonicalString(
        "1000",
        "get",
        "/api/v1/public/posts",
        "category=x&page=2",
        "abc",
      ),
    ).toBe("1000.GET./api/v1/public/posts.category=x&page=2.abc");
  });

  it("hashBody matches sha256 of the raw body (empty body included)", () => {
    expect(hashBody("")).toBe(
      crypto.createHash("sha256").update("").digest("hex"),
    );
    expect(hashBody('{"a":1}')).toBe(
      crypto.createHash("sha256").update('{"a":1}').digest("hex"),
    );
  });
});

describe("signedCmsRequest — signing", () => {
  it("sends a signature the backend (PHP logic) accepts; query is bound", async () => {
    const stub = await startStub(() => ({
      status: 200,
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ ok: true }),
    }));
    envFor(stub);

    await signedCmsRequest<{ ok: boolean }>({
      path: "posts",
      query: { category: "x", page: 2 },
    });

    expect(stub.requests).toHaveLength(1);
    const rec = stub.requests[0];
    // Query reaches the URL...
    expect(rec.url).toBe("/api/v1/public/posts?category=x&page=2");
    // ...and the signature binds the canonical query.
    expect(rec.headers["x-api-signature"]).toBe(expectedSignature(rec, SECRET));
    expect(rec.headers["x-api-timestamp"]).toMatch(/^\d+$/);
  });

  it("signs POST bodies and sends the JSON content type", async () => {
    const stub = await startStub(() => ({
      status: 200,
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ status: "ok" }),
    }));
    envFor(stub);

    await signedCmsRequest<{ status: string }>({
      path: "visitors",
      method: "POST",
      body: JSON.stringify({ path: "/", referer: undefined }),
    });

    const rec = stub.requests[0];
    expect(rec.method).toBe("POST");
    expect(rec.body).toBe(JSON.stringify({ path: "/", referer: undefined }));
    expect(rec.headers["content-type"]).toBe("application/json");
    expect(rec.headers["x-api-signature"]).toBe(expectedSignature(rec, SECRET));
  });

  it("emits a fresh timestamp within the runtime ±300s window", async () => {
    const stub = await startStub(() => ({
      status: 200,
      headers: { "content-type": "application/json" },
      body: "{}",
    }));
    envFor(stub);

    await signedCmsRequest({ path: "navigation" });
    const ts = Number(stub.requests[0].headers["x-api-timestamp"]);
    expect(Math.abs(Math.floor(Date.now() / 1000) - ts)).toBeLessThanOrEqual(3);
  });
});

describe("signedCmsRequest — sanitized error taxonomy", () => {
  it("throws ApiAuthError on 401 without leaking the secret", async () => {
    const stub = await startStub(() => ({
      status: 401,
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ message: "nope" }),
    }));
    envFor(stub);

    await expect(signedCmsRequest({ path: "navigation" })).rejects.toThrow(
      ApiAuthError,
    );
    await expect(signedCmsRequest({ path: "navigation" })).rejects.toThrow(
      /authentication failed \(401\)/,
    );
    // Secret never appears in any error.
    await expect(
      signedCmsRequest({ path: "navigation" }),
    ).rejects.toSatisfy((err: unknown) => !String(err).includes(SECRET));
  });

  it("throws ApiThrottledError on 429 (retryable) and parses Retry-After", async () => {
    const stub = await startStub(() => ({
      status: 429,
      headers: { "content-type": "application/json", "retry-after": "1" },
      body: "{}",
    }));
    envFor(stub);

    const err = await signedCmsRequest({ path: "posts" }).catch((e) => e);
    expect(err).toBeInstanceOf(ApiThrottledError);
    expect((err as ApiThrottledError).retryAfterMs).toBe(1000);
  });

  it("throws ApiServerError on 503 (retryable) and 500 (terminal)", async () => {
    const stub503 = await startStub(() => ({
      status: 503,
      headers: { "content-type": "application/json" },
      body: "{}",
    }));
    envFor(stub503);
    await expect(signedCmsRequest({ path: "posts" })).rejects.toThrow(
      ApiServerError,
    );

    const stub500 = await startStub(() => ({
      status: 500,
      headers: { "content-type": "application/json" },
      body: "{}",
    }));
    envFor(stub500);
    await expect(signedCmsRequest({ path: "posts" })).rejects.toThrow(
      ApiServerError,
    );
  });

  it("throws ApiContractError on a required-endpoint 404", async () => {
    const stub = await startStub(() => ({
      status: 404,
      headers: { "content-type": "application/json" },
      body: "{}",
    }));
    envFor(stub);
    await expect(signedCmsRequest({ path: "homepage" })).rejects.toThrow(
      ApiContractError,
    );
  });

  it("resolves to null on a user-resource 404 (allowUserResource404)", async () => {
    const stub = await startStub(() => ({
      status: 404,
      headers: { "content-type": "application/json" },
      body: "{}",
    }));
    envFor(stub);
    await expect(
      signedCmsRequest({ path: "posts/missing", allowUserResource404: true }),
    ).resolves.toBeNull();
  });

  it("throws ApiPayloadError on malformed JSON", async () => {
    const stub = await startStub(() => ({
      status: 200,
      headers: { "content-type": "application/json" },
      body: "<<not json>>",
    }));
    envFor(stub);
    await expect(signedCmsRequest({ path: "navigation" })).rejects.toThrow(
      ApiPayloadError,
    );
    await expect(signedCmsRequest({ path: "navigation" })).rejects.toThrow(
      /Malformed JSON/,
    );
  });

  it("throws ApiPayloadError on a non-JSON content type", async () => {
    const stub = await startStub(() => ({
      status: 200,
      headers: { "content-type": "text/html" },
      body: "<html/>",
    }));
    envFor(stub);
    await expect(signedCmsRequest({ path: "navigation" })).rejects.toThrow(
      /Expected JSON response/,
    );
  });

  it("throws ApiRequestError on an unhandled non-2xx status (e.g. 403)", async () => {
    const stub = await startStub(() => ({
      status: 403,
      headers: { "content-type": "application/json" },
      body: "{}",
    }));
    envFor(stub);
    await expect(signedCmsRequest({ path: "posts" })).rejects.toThrow(
      ApiRequestError,
    );
  });

  it("throws ApiTransportError when the response exceeds the size limit", async () => {
    const stub = await startStub(() => ({
      status: 200,
      headers: { "content-type": "application/json" },
      body: "x".repeat(10_000),
    }));
    envFor(stub);
    await expect(
      signedCmsRequest({ path: "posts", maxResponseBytes: 512 }),
    ).rejects.toThrow(ApiTransportError);
  });

  it("throws ApiTransportError on wall-clock timeout (delayed full response)", async () => {
    const stub = await startStub(() => ({
      status: 200,
      headers: { "content-type": "application/json" },
      body: "{}",
      delayMs: 600,
    }));
    envFor(stub);
    await expect(
      signedCmsRequest({ path: "posts", timeoutMs: 150 }),
    ).rejects.toThrow(/timed out/);
  });

  it("throws ApiTransportError on wall-clock timeout even when the response trickles", async () => {
    // Trickle body in small chunks every 80ms. A socket idle timeout of 150ms
    // would keep resetting on each chunk; the wall-clock timer must still fire.
    const stub = await startStub(() => ({
      status: 200,
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ data: "x".repeat(200) }),
      trickleChunkDelayMs: 80,
    }));
    envFor(stub);
    await expect(
      signedCmsRequest({ path: "posts", timeoutMs: 150 }),
    ).rejects.toThrow(/timed out/);
  });

  it("throws ApiTransportError on connection refusal (no fetch used)", async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);

    // Start then close a stub to claim then release a real port.
    const closed = await startStub(() => ({ status: 200, body: "{}" }));
    const port = closed.port;
    await closed.close();
    stubs.pop();

    process.env.BACKEND_API_BASE_URL = `http://127.0.0.1:${port}/api/v1/public`;
    process.env.BACKEND_API_SHARED_SECRET = SECRET;

    await expect(signedCmsRequest({ path: "posts" })).rejects.toThrow(
      ApiTransportError,
    );
    // Signed reads must never go through Next's global fetch.
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});

describe("BACKEND_API_RESOLVE (DNS bypass for the API host)", () => {
  it("reaches the backend through the pinned IP without resolving the API hostname", async () => {
    const stub = await startStub(() => ({
      status: 200,
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ ok: true }),
    }));
    envFor(stub);
    // No resolver answers for this name; only the pinned IP can reach the stub.
    process.env.BACKEND_API_BASE_URL = `http://backend.invalid:${stub.port}/api/v1/public`;
    process.env.BACKEND_API_RESOLVE = "127.0.0.1";

    await signedCmsRequest<{ ok: boolean }>({ path: "navigation" });

    expect(stub.requests).toHaveLength(1);
    expect(stub.requests[0].url).toBe("/api/v1/public/navigation");
  });

  it("still goes through DNS when unset, so an unresolvable host fails as a transport error", async () => {
    const stub = await startStub(() => ({
      status: 200,
      headers: { "content-type": "application/json" },
      body: "{}",
    }));
    envFor(stub);
    process.env.BACKEND_API_BASE_URL = `http://backend.invalid:${stub.port}/api/v1/public`;

    await expect(signedCmsRequest({ path: "navigation", timeoutMs: 1_500 })).rejects.toBeInstanceOf(
      ApiTransportError,
    );
    expect(stub.requests).toHaveLength(0);
  });

  it("rejects a value that is not an IP literal without echoing it", async () => {
    const stub = await startStub(() => ({
      status: 200,
      headers: { "content-type": "application/json" },
      body: "{}",
    }));
    envFor(stub);
    process.env.BACKEND_API_RESOLVE = "api.pn-tanahgrogot.go.id";

    const attempt = signedCmsRequest({ path: "navigation" });

    await expect(attempt).rejects.toThrow(/BACKEND_API_RESOLVE must be an IP literal/);
    await expect(attempt).rejects.not.toThrow(/pn-tanahgrogot/);
    expect(stub.requests).toHaveLength(0);
  });
});

describe("signedCmsRequestWithRetry", () => {
  it("retries retryable 5xx, regenerating a valid signature per attempt", async () => {
    let calls = 0;
    const stub = await startStub(() => {
      calls++;
      if (calls < 3) {
        return { status: 503, headers: { "content-type": "application/json" }, body: "{}" };
      }
      return { status: 200, headers: { "content-type": "application/json" }, body: JSON.stringify({ ok: true }) };
    });
    envFor(stub);

    const result = await signedCmsRequestWithRetry<{ ok: boolean }>(
      { path: "navigation" },
      { maxAttempts: 3 },
    );

    expect(result).toEqual({ ok: true });
    expect(stub.requests).toHaveLength(3);
    // Each attempt was independently signed against its own timestamp+path.
    for (const rec of stub.requests) {
      expect(rec.headers["x-api-signature"]).toBe(expectedSignature(rec, SECRET));
    }
    // Timestamps are non-decreasing — never reused from an earlier attempt.
    const timestamps = stub.requests.map((r) =>
      Number(r.headers["x-api-timestamp"]),
    );
    for (let i = 1; i < timestamps.length; i++) {
      expect(timestamps[i]).toBeGreaterThanOrEqual(timestamps[i - 1]);
    }
  });

  it("does not retry 401 (authentication failures are terminal)", async () => {
    const stub = await startStub(() => ({
      status: 401,
      headers: { "content-type": "application/json" },
      body: "{}",
    }));
    envFor(stub);

    await expect(
      signedCmsRequestWithRetry({ path: "navigation" }, { maxAttempts: 3 }),
    ).rejects.toThrow(ApiAuthError);
    expect(stub.requests).toHaveLength(1);
  });

  it("does not retry malformed JSON (terminal payload error)", async () => {
    const stub = await startStub(() => ({
      status: 200,
      headers: { "content-type": "application/json" },
      body: "nope",
    }));
    envFor(stub);

    await expect(
      signedCmsRequestWithRetry({ path: "navigation" }, { maxAttempts: 3 }),
    ).rejects.toThrow(ApiPayloadError);
    expect(stub.requests).toHaveLength(1);
  });
});

describe("signedCmsRequestWithRetry — monotonic 12s budget", () => {
  it("exports the plan logical-request budget of 12 seconds", () => {
    expect(LOGICAL_REQUEST_BUDGET_MS).toBe(12_000);
  });

  it("stops retrying once the remaining monotonic budget is exhausted", async () => {
    // Each attempt times out after 80ms. With a 200ms total budget the second
    // attempt + backoff cannot all fit, so the loop must terminate without
    // burning the full maxAttempts count.
    let calls = 0;
    const stub = await startStub(() => {
      calls++;
      return {
        status: 503,
        headers: { "content-type": "application/json" },
        body: "{}",
        delayMs: 80,
      };
    });
    envFor(stub);

    await expect(
      signedCmsRequestWithRetry(
        { path: "navigation", timeoutMs: 80 },
        { maxAttempts: 5, budgetMs: 200 },
      ),
    ).rejects.toThrow();

    // Must not have used all 5 attempts under a 200ms budget.
    expect(calls).toBeLessThan(5);
    expect(calls).toBeGreaterThanOrEqual(1);
  });
});

describe("signedCmsRequest — default per-attempt timeout", () => {
  // The stub answers over real loopback I/O, so yield to the event loop instead
  // of advancing the (faked) clock.
  const flushIo = async () => {
    for (let i = 0; i < 5; i++) {
      await new Promise<void>((resolve) => setImmediate(resolve));
    }
  };

  const settle = <T,>(promise: Promise<T>) =>
    promise.then(
      (value) => ({ ok: true as const, value }),
      (error: unknown) => ({ ok: false as const, error }),
    );

  afterEach(() => {
    vi.useRealTimers();
  });

  it("keeps waiting for a slow-but-alive backend instead of failing at 5s", async () => {
    const stub = await startStub(() => ({
      status: 200,
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ ok: true }),
      delayMs: 7_000,
    }));
    envFor(stub);
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "performance"] });

    const outcome = settle(signedCmsRequest<{ ok: boolean }>({ path: "posts" }));
    await flushIo();
    await vi.advanceTimersByTimeAsync(7_000);
    await flushIo();

    await expect(outcome).resolves.toEqual({ ok: true, value: { ok: true } });
  });

  it("times out a silent backend at 8s, leaving one retry inside the 12s budget", async () => {
    const stub = await startStub(() => ({
      status: 200,
      headers: { "content-type": "application/json" },
      body: "{}",
      delayMs: 60_000,
    }));
    envFor(stub);
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "performance"] });

    const attempts: number[] = [];
    const outcome = settle(
      signedCmsRequestWithRetry<{ ok: boolean }>({
        path: "navigation",
        onAttempt: (observation) => {
          attempts.push(observation.attempt);
        },
      }),
    );
    await vi.advanceTimersByTimeAsync(12_500);

    const result = await outcome;
    expect(result.ok).toBe(false);
    expect(result.ok ? null : result.error).toBeInstanceOf(ApiTransportError);
    expect(String(result.ok ? "" : result.error)).toMatch(
      /timed out after \d+(\.\d+)?ms/,
    );
    expect(attempts).toEqual([1, 2]);
  });
});

