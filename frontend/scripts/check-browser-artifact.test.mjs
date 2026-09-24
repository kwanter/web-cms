// Regression tests for the release browser-artifact guard: loopback bases must
// be rejected, including IPv4-mapped IPv6 hosts (WHATWG normalizes
// [::ffff:127.0.0.1] to [::ffff:7f00:1]).
// Run with: npx vitest run scripts/check-browser-artifact.test.mjs
import { expect, test } from "vitest";

import { normalizeBase } from "./check-browser-artifact.mjs";

test("rejects IPv4-mapped loopback bases", () => {
  expect(() => normalizeBase("https://[::ffff:127.0.0.1]/api/v1")).toThrow();
  expect(() => normalizeBase("https://[::ffff:7f00:1]/api/v1")).toThrow();
});

test("rejects dotted-quad and IPv6 loopback bases", () => {
  expect(() => normalizeBase("https://127.0.0.1/api/v1")).toThrow();
  expect(() => normalizeBase("https://127.1.2.3/api/v1")).toThrow();
  expect(() => normalizeBase("https://[::1]/api/v1")).toThrow();
  expect(() => normalizeBase("https://localhost/api/v1")).toThrow();
});

test("rejects non-HTTPS, credentialed, and non-api/v1 bases", () => {
  expect(() => normalizeBase("http://api.example.com/api/v1")).toThrow();
  expect(() => normalizeBase("https://user:pass@api.example.com/api/v1")).toThrow();
  expect(() => normalizeBase("https://api.example.com/other")).toThrow();
});

test("accepts public HTTPS bases and trims trailing slashes", () => {
  expect(normalizeBase("https://api.example.com/api/v1/")).toBe("https://api.example.com/api/v1");
  expect(normalizeBase("https://api.pn-tanahgrogot.go.id/api/v1")).toBe(
    "https://api.pn-tanahgrogot.go.id/api/v1",
  );
});
