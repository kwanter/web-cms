import { createHmac, createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import {
  canonicalizeQuery,
  MalformedQueryError,
} from "@/lib/canonical-query";
import {
  buildBuildV1CanonicalString,
  buildRuntimeCanonicalString,
  hashBody,
} from "@/lib/cms-transport";

function loadFixtures() {
  const candidates = [
    path.resolve(process.cwd(), "../fixtures/api-signature/canonical-query.json"),
    path.resolve(process.cwd(), "fixtures/api-signature/canonical-query.json"),
  ];
  for (const c of candidates) {
    try {
      return JSON.parse(readFileSync(c, "utf8"));
    } catch {
      // try next
    }
  }
  throw new Error("Shared canonical-query fixtures not found");
}

describe("canonicalizeQuery — shared fixtures", () => {
  const fixtures = loadFixtures();

  for (const c of fixtures.cases) {
    it(`${c.id}`, () => {
      if (c.valid) {
        expect(canonicalizeQuery(c.raw_query)).toBe(c.expected);
      } else {
        expect(() => canonicalizeQuery(c.raw_query)).toThrow(MalformedQueryError);
      }
    });
  }
});

describe("signature fixtures — fixed expected HMAC parity", () => {
  const fixtures = loadFixtures();

  for (const c of fixtures.signature_cases) {
    it(`${c.id} matches fixed expected_hmac`, () => {
      expect(c.expected_hmac).toMatch(/^[0-9a-f]{64}$/);
      const bodyHash = hashBody(c.body);
      let canonical: string;
      if (c.key_id === "build-v1") {
        const q = canonicalizeQuery(c.raw_query);
        canonical = buildBuildV1CanonicalString(
          c.timestamp,
          c.method,
          c.path,
          q,
          bodyHash,
        );
      } else {
        const q = canonicalizeQuery(c.raw_query);
        canonical = buildRuntimeCanonicalString(
          c.timestamp,
          c.method,
          c.path,
          q,
          bodyHash,
        );
      }
      const signature = createHmac("sha256", c.secret_hex)
        .update(canonical)
        .digest("hex");
      expect(signature).toBe(c.expected_hmac);
      expect(bodyHash).toBe(
        createHash("sha256").update(c.body).digest("hex"),
      );
    });
  }

  it("mutating any canonical field differs from the fixed expected HMAC", () => {
    const c = fixtures.signature_cases.find(
      (x: { id: string }) => x.id === "build-v1-get-with-query",
    );
    expect(c).toBeTruthy();
    const bodyHash = hashBody(c.body);
    const q = canonicalizeQuery(c.raw_query);
    const mutated = buildBuildV1CanonicalString(
      c.timestamp,
      c.method,
      c.path + "/mutated",
      q,
      bodyHash,
    );
    const signature = createHmac("sha256", c.secret_hex)
      .update(mutated)
      .digest("hex");
    expect(signature).not.toBe(c.expected_hmac);
  });
});
