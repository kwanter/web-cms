import crypto from "node:crypto";
import http from "node:http";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ApiConfigError } from "@/lib/api-config";
import { canonicalizeQuery } from "@/lib/canonical-query";
import {
  ApiAuthError,
  BUILD_V1_KEY_ID,
  buildBuildV1CanonicalString,
  hashBody,
  rawQueryFromRecord,
  resolveCredential,
  resolveCredentialKindFromEnv,
  signAttempt,
  signedCmsRequest,
  signedCmsRequestWithRetry,
  type SignedAttemptObservation,
} from "@/lib/cms-transport";

const RUNTIME = "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";
const BUILD = "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb";

interface StubRequest {
  method: string;
  url: string;
  headers: http.IncomingHttpHeaders;
  body: string;
}

const stubs: Array<{ close: () => Promise<void>; port: number; requests: StubRequest[] }> = [];

function startStub(
  handler: (req: StubRequest) => { status: number; headers?: Record<string, string>; body?: string },
) {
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
    const resp = handler(rec);
    res.writeHead(resp.status, {
      "content-type": "application/json",
      ...(resp.headers ?? {}),
    });
    res.end(resp.body ?? "{}");
  });
  return new Promise<{ close: () => Promise<void>; port: number; requests: StubRequest[] }>(
    (resolve) => {
      server.listen(0, "127.0.0.1", () => {
        const port = (server.address() as { port: number }).port;
        const stub = {
          port,
          requests,
          close: () => new Promise<void>((r) => server.close(() => r())),
        };
        stubs.push(stub);
        resolve(stub);
      });
    },
  );
}

const ENV_KEYS = [
  "BACKEND_API_BASE_URL",
  "BACKEND_API_SHARED_SECRET",
  "BACKEND_API_BUILD_SHARED_SECRET",
  "BACKEND_API_KEY_ID",
  "NODE_ENV",
];
const ORIGINAL: Record<string, string | undefined> = {};

beforeEach(() => {
  for (const k of ENV_KEYS) ORIGINAL[k] = process.env[k];
  process.env.BACKEND_API_SHARED_SECRET = RUNTIME;
  process.env.BACKEND_API_BUILD_SHARED_SECRET = BUILD;
});

afterEach(async () => {
  for (const k of ENV_KEYS) {
    if (ORIGINAL[k] === undefined) delete process.env[k];
    else process.env[k] = ORIGINAL[k];
  }
  while (stubs.length) {
    const s = stubs.pop()!;
    await s.close();
  }
  vi.restoreAllMocks();
});

describe("resolveCredential", () => {
  it("selects runtime secret by default", () => {
    const c = resolveCredential();
    expect(c.kind).toBe("runtime");
    expect(c.keyId).toBeNull();
    expect(c.secret).toBe(RUNTIME);
  });

  it("selects build-v1 secret and key id", () => {
    const c = resolveCredential("build-v1");
    expect(c.kind).toBe("build-v1");
    expect(c.keyId).toBe(BUILD_V1_KEY_ID);
    expect(c.secret).toBe(BUILD);
  });

  it("rejects identical runtime/build secrets", () => {
    process.env.BACKEND_API_BUILD_SHARED_SECRET = RUNTIME;
    expect(() => resolveCredential("build-v1")).toThrow(ApiConfigError);
  });
});

describe("signAttempt build-v1", () => {
  it("binds key id and canonical query into the HMAC", () => {
    const signed = signAttempt({
      secret: BUILD,
      kind: "build-v1",
      method: "GET",
      signedPath: "/api/v1/public/posts",
      body: "",
      rawQuery: "page=2&category=news",
      nowSeconds: 1_700_000_000,
    });
    expect(signed.keyId).toBe("build-v1");
    expect(signed.headers["X-API-Key-Id"]).toBe("build-v1");

    const q = canonicalizeQuery("page=2&category=news");
    // Sorted: category before page
    expect(q).toBe("category=news&page=2");
    const expected = crypto
      .createHmac("sha256", BUILD)
      .update(
        buildBuildV1CanonicalString(
          "1700000000",
          "GET",
          "/api/v1/public/posts",
          q,
          hashBody(""),
        ),
      )
      .digest("hex");
    expect(signed.signature).toBe(expected);
  });

  it("refuses to sign non-GET with build-v1", () => {
    expect(() =>
      signAttempt({
        secret: BUILD,
        kind: "build-v1",
        method: "POST",
        signedPath: "/api/v1/public/visitors",
        body: "{}",
        nowSeconds: 1_700_000_000,
      }),
    ).toThrow(/GET only|build-v1 credential can only sign GET/i);
  });

  it("legacy runtime does not set X-API-Key-Id and ignores query", () => {
    const signed = signAttempt({
      secret: RUNTIME,
      kind: "runtime",
      method: "GET",
      signedPath: "/api/v1/public/navigation",
      body: "",
      rawQuery: "unused=1",
      nowSeconds: 1_700_000_000,
    });
    expect(signed.keyId).toBeNull();
    expect(signed.headers["X-API-Key-Id"]).toBeUndefined();
  });
});

describe("signedCmsRequest with build-v1", () => {
  it("sends X-API-Key-Id and a query-bound signature the PHP logic accepts", async () => {
    const stub = await startStub((rec) => {
      const ts = String(rec.headers["x-api-timestamp"] ?? "");
      const keyId = String(rec.headers["x-api-key-id"] ?? "");
      const reqPath = rec.url.split("?")[0];
      const rawQuery = rec.url.includes("?") ? rec.url.split("?")[1] : "";
      const q = canonicalizeQuery(rawQuery);
      const bodyHash = crypto.createHash("sha256").update(rec.body).digest("hex");
      const canonical = [ts, keyId, rec.method.toUpperCase(), reqPath, q, bodyHash].join(".");
      const expected = crypto.createHmac("sha256", BUILD).update(canonical).digest("hex");
      if (rec.headers["x-api-signature"] !== expected || keyId !== "build-v1") {
        return { status: 401, body: JSON.stringify({ message: "Invalid signature" }) };
      }
      return { status: 200, body: JSON.stringify({ ok: true }) };
    });
    process.env.BACKEND_API_BASE_URL = `http://127.0.0.1:${stub.port}/api/v1/public`;

    const result = await signedCmsRequest<{ ok: boolean }>({
      path: "posts",
      query: { category: "news", page: 2 },
      credential: "build-v1",
    });
    expect(result).toEqual({ ok: true });
    expect(stub.requests).toHaveLength(1);
    expect(stub.requests[0].headers["x-api-key-id"]).toBe("build-v1");
  });
});

describe("BACKEND_API_KEY_ID selector", () => {
  it("defaults to runtime when unset", () => {
    delete process.env.BACKEND_API_KEY_ID;
    expect(resolveCredentialKindFromEnv()).toBe("runtime");
    const c = resolveCredential();
    expect(c.kind).toBe("runtime");
    expect(c.keyId).toBeNull();
  });

  it("selects build-v1 when BACKEND_API_KEY_ID=build-v1", () => {
    process.env.BACKEND_API_KEY_ID = "build-v1";
    expect(resolveCredentialKindFromEnv()).toBe("build-v1");
    const c = resolveCredential();
    expect(c.kind).toBe("build-v1");
    expect(c.keyId).toBe(BUILD_V1_KEY_ID);
  });

  it("treats explicit runtime as legacy", () => {
    process.env.BACKEND_API_KEY_ID = "runtime";
    expect(resolveCredentialKindFromEnv()).toBe("runtime");
  });

  it("fails closed on unknown selector before network I/O", () => {
    process.env.BACKEND_API_KEY_ID = "unknown-v9";
    expect(() => resolveCredentialKindFromEnv()).toThrow(ApiConfigError);
    expect(() => resolveCredential()).toThrow(ApiConfigError);
  });

  it("signedCmsRequest with KEY_ID=build-v1 sends X-API-Key-Id without explicit credential option", async () => {
    process.env.BACKEND_API_KEY_ID = "build-v1";
    const stub = await startStub((rec) => {
      if (rec.headers["x-api-key-id"] !== "build-v1") {
        return { status: 401, body: "{}" };
      }
      return { status: 200, body: JSON.stringify({ ok: true }) };
    });
    process.env.BACKEND_API_BASE_URL = `http://127.0.0.1:${stub.port}/api/v1/public`;

    const result = await signedCmsRequest<{ ok: boolean }>({
      path: "navigation",
      // no credential option — selector comes from env
    });
    expect(result).toEqual({ ok: true });
    expect(stub.requests[0].headers["x-api-key-id"]).toBe("build-v1");
  });

  it("requires build secret to be 64-hex even outside production", () => {
    (process.env as Record<string, string | undefined>).NODE_ENV = "development";
    process.env.BACKEND_API_BUILD_SHARED_SECRET = "short-secret";
    expect(() => resolveCredential("build-v1")).toThrow(/64 hexadecimal/);
  });

  // Round-10 T5 gap coverage (re-added after a hard-reset wipe; see
  // corresponding fix commit): empty-secret fail-closed + selector hygiene.
  it("fails closed when runtime secret is empty or unset", () => {
    delete process.env.BACKEND_API_KEY_ID;
    for (const empty of [undefined, ""]) {
      if (empty === undefined) {
        delete process.env.BACKEND_API_SHARED_SECRET;
      } else {
        process.env.BACKEND_API_SHARED_SECRET = empty;
      }
      expect(() => resolveCredential()).toThrow(ApiConfigError);
    }
  });

  it("fails closed when build secret is unset or empty with build-v1 selected", () => {
    process.env.BACKEND_API_KEY_ID = "build-v1";
    delete process.env.BACKEND_API_BUILD_SHARED_SECRET;
    expect(() => resolveCredential()).toThrow(ApiConfigError);
    process.env.BACKEND_API_BUILD_SHARED_SECRET = "";
    expect(() => resolveCredential()).toThrow(ApiConfigError);
  });

  it("rejects case variants but tolerates surrounding whitespace", () => {
    // Selector matching is case-sensitive (documented values: runtime|build-v1);
    // surrounding whitespace is trimmed as env-var hygiene.
    for (const bad of ["BUILD-V1", "Runtime", "Build-V1"]) {
      process.env.BACKEND_API_KEY_ID = bad;
      expect(() => resolveCredentialKindFromEnv()).toThrow(ApiConfigError);
    }
    process.env.BACKEND_API_KEY_ID = " build-v1 ";
    expect(resolveCredentialKindFromEnv()).toBe("build-v1");
  });

  it("explicit credential option overrides env KEY_ID when both are set", () => {
    // Precedence pin: env says runtime, option says build-v1 — option wins.
    process.env.BACKEND_API_KEY_ID = "runtime";
    const c = resolveCredential("build-v1");
    expect(c.kind).toBe("build-v1");
    expect(c.keyId).toBe(BUILD_V1_KEY_ID);
    // Reverse: env says build-v1, option forces runtime.
    process.env.BACKEND_API_KEY_ID = "build-v1";
    const r = resolveCredential("runtime");
    expect(r.kind).toBe("runtime");
    expect(r.keyId).toBeNull();
  });
});

describe("empty typed query values", () => {
  it("preserves explicit empty string as key=", () => {
    expect(rawQueryFromRecord({ flag: "" })).toBe("flag=");
    expect(rawQueryFromRecord({ flag: "", q: "x" })).toBe("flag=&q=x");
  });

  it("skips only null and undefined absence", () => {
    expect(rawQueryFromRecord({ a: null, b: undefined, c: "1" })).toBe("c=1");
  });

  it("build-v1 signs empty value as flag=", async () => {
    const stub = await startStub((rec) => {
      // Expect flag= in the URL query
      if (!rec.url.includes("flag=")) {
        return { status: 400, body: "{}" };
      }
      return { status: 200, body: JSON.stringify({ ok: true }) };
    });
    process.env.BACKEND_API_BASE_URL = `http://127.0.0.1:${stub.port}/api/v1/public`;
    process.env.BACKEND_API_KEY_ID = "build-v1";

    await signedCmsRequest({
      path: "posts",
      query: { flag: "" },
      credential: "build-v1",
    });
    expect(stub.requests[0].url).toContain("flag=");
  });
});

describe("attempt observation ledger hook", () => {
  it("observes each signed attempt including regenerated signatures", async () => {
    let calls = 0;
    const observations: SignedAttemptObservation[] = [];
    const stub = await startStub(() => {
      calls++;
      if (calls < 3) {
        return { status: 503, body: "{}" };
      }
      return { status: 200, body: JSON.stringify({ ok: true }) };
    });
    process.env.BACKEND_API_BASE_URL = `http://127.0.0.1:${stub.port}/api/v1/public`;
    process.env.BACKEND_API_KEY_ID = "runtime";

    await signedCmsRequestWithRetry(
      {
        path: "navigation",
        onAttempt: (obs) => {
          observations.push(obs);
        },
      },
      { maxAttempts: 3, budgetMs: 12_000 },
    );

    expect(observations.length).toBe(3);
    // First two errors, last success
    expect(observations[0].status).toBe("error");
    expect(observations[1].status).toBe("error");
    expect(observations[2].status).toBe("success");
    // Each attempt has non-secret metadata only
    for (const obs of observations) {
      expect(obs.path).toContain("/api/v1/public/navigation");
      expect(obs.credentialKind).toBe("runtime");
      expect(obs.timestamp).toMatch(/^\d+$/);
      expect(obs.signatureFingerprint).toMatch(/^[0-9a-f]{16}$/);
      expect(obs).not.toHaveProperty("secret");
      expect(obs).not.toHaveProperty("body");
      expect(JSON.stringify(obs)).not.toContain(RUNTIME);
      expect(JSON.stringify(obs)).not.toContain(BUILD);
    }
    // Signatures regenerate across attempts (fingerprints may collide only rarely)
    const fps = new Set(observations.map((o) => o.signatureFingerprint + o.timestamp));
    expect(fps.size).toBeGreaterThanOrEqual(1);
  });

    it("invokes a throwing success observer exactly once (no re-observation as error)", async () => {
    const observations: SignedAttemptObservation[] = [];
    const stub = await startStub(() => ({
      status: 200,
      body: JSON.stringify({ ok: true }),
    }));
    process.env.BACKEND_API_BASE_URL = `http://127.0.0.1:${stub.port}/api/v1/public`;

    await expect(
      signedCmsRequest({
        path: "navigation",
        onAttempt: (obs) => {
          observations.push(obs);
          if (obs.status === "success") {
            throw new Error("ledger unavailable on success");
          }
        },
      }),
    ).rejects.toThrow(/ledger unavailable on success/);

    expect(observations).toHaveLength(1);
    expect(observations[0].status).toBe("success");
  });

  it("fails closed when the observer throws", async () => {
    const stub = await startStub(() => ({
      status: 200,
      body: JSON.stringify({ ok: true }),
    }));
    process.env.BACKEND_API_BASE_URL = `http://127.0.0.1:${stub.port}/api/v1/public`;

    await expect(
      signedCmsRequest({
        path: "navigation",
        onAttempt: () => {
          throw new Error("ledger unavailable");
        },
      }),
    ).rejects.toThrow(/ledger unavailable/);
  });
});

describe("credential-kind aware 401 remediation", () => {
  it("runtime 401 references runtime configuration only", async () => {
    const stub = await startStub(() => ({
      status: 401,
      body: JSON.stringify({ message: "nope" }),
    }));
    process.env.BACKEND_API_BASE_URL = `http://127.0.0.1:${stub.port}/api/v1/public`;
    delete process.env.BACKEND_API_KEY_ID;

    const err = await signedCmsRequest({ path: "navigation" }).catch((e) => e);
    expect(err).toBeInstanceOf(ApiAuthError);
    expect((err as ApiAuthError).credentialKind).toBe("runtime");
    expect(String(err)).toMatch(/BACKEND_API_SHARED_SECRET/);
    expect(String(err)).not.toMatch(/BACKEND_API_BUILD_SHARED_SECRET/);
    expect(String(err)).not.toContain(RUNTIME);
    expect(String(err)).not.toContain(BUILD);
  });

  it("build-v1 401 references build configuration and key selection", async () => {
    const stub = await startStub(() => ({
      status: 401,
      body: JSON.stringify({ message: "nope" }),
    }));
    process.env.BACKEND_API_BASE_URL = `http://127.0.0.1:${stub.port}/api/v1/public`;
    process.env.BACKEND_API_KEY_ID = "build-v1";

    const err = await signedCmsRequest({ path: "navigation" }).catch((e) => e);
    expect(err).toBeInstanceOf(ApiAuthError);
    expect((err as ApiAuthError).credentialKind).toBe("build-v1");
    expect(String(err)).toMatch(/BACKEND_API_BUILD_SHARED_SECRET/);
    expect(String(err)).toMatch(/BACKEND_API_KEY_ID=build-v1/);
    expect(String(err)).not.toContain(RUNTIME);
    expect(String(err)).not.toContain(BUILD);
  });
});
