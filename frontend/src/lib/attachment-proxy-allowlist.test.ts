import { describe, expect, it } from "vitest";

import {
  ATTACHMENT_PROXY_PATH_PATTERN,
  ATTACHMENT_PROXY_ROOTS,
  ATTACHMENT_PROXY_SEGMENT,
  ATTACHMENT_PROXY_STORAGE_PATH_PATTERN,
} from "./attachment-proxy-allowlist";

describe("ATTACHMENT_PROXY_PATH_PATTERN (proxy-relative)", () => {
  it.each([
    "attachments/report.pdf",
    "media/aB3xY9zQ/2026/09/laporan.pdf",
    "media/a/x.pdf",
    "attachments/archive.tar.gz",
    "attachments/file.name.with.dots",
  ])("accepts %s", (proxyPath) => {
    expect(ATTACHMENT_PROXY_PATH_PATTERN.test(proxyPath)).toBe(true);
  });

  it.each([
    "",
    "/attachments/report.pdf",
    "attachments/",
    "attachments/.env",
    "attachments/./x.pdf",
    "media/../.env",
    "posts/editor/x.png",
    "livewire-tmp/x",
    "attachments/re port.pdf",
  ])("rejects %s", (proxyPath) => {
    expect(ATTACHMENT_PROXY_PATH_PATTERN.test(proxyPath)).toBe(false);
  });
});

describe("ATTACHMENT_PROXY_STORAGE_PATH_PATTERN (/storage/-anchored)", () => {
  it.each([
    "/storage/attachments/report.pdf",
    "/storage/media/aB3xY9zQ/2026/09/laporan.pdf",
  ])("accepts %s", (pathname) => {
    expect(ATTACHMENT_PROXY_STORAGE_PATH_PATTERN.test(pathname)).toBe(true);
  });

  it.each([
    "/storage/posts/x.png",
    "/storage/attachments/.env",
    "/uploads/attachments/x.pdf",
  ])("rejects %s", (pathname) => {
    expect(ATTACHMENT_PROXY_STORAGE_PATH_PATTERN.test(pathname)).toBe(false);
  });
});

describe("allowlist constants", () => {
  it("enumerates exactly the approved storage roots (ADR-0007)", () => {
    expect([...ATTACHMENT_PROXY_ROOTS]).toEqual(["attachments", "media"]);
  });

  it("builds segments that can never start with a dot (SEC-002)", () => {
    expect(ATTACHMENT_PROXY_SEGMENT.startsWith("[A-Za-z0-9_-]")).toBe(true);
  });
});
