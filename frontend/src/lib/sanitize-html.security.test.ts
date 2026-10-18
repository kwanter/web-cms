import { describe, expect, it } from "vitest";

import { sanitizeHtml } from "./sanitize-html";

describe("sanitizeHtml security regression", () => {
  it("removes raw-text script payloads", () => {
    const output = sanitizeHtml('<xmp><script>alert("xss")</script></xmp><p>safe</p>');

    expect(output).not.toContain("<script");
    expect(output).toContain("<p>safe</p>");
  });

  it("drops untrusted iframe sources", () => {
    const output = sanitizeHtml('<iframe src="https://evil.test/embed"></iframe><p>safe</p>');

    expect(output).not.toContain("iframe");
    expect(output).toContain("<p>safe</p>");
  });

  it("uses an origin-only referrer for YouTube embeds", () => {
    const output = sanitizeHtml(
      '<iframe src="https://www.youtube.com/embed/demo" sandbox="allow-same-origin allow-scripts" referrerpolicy="no-referrer"></iframe>',
    );

    expect(output).toContain('src="https://www.youtube.com/embed/demo"');
    // allow-same-origin is intentionally absent — sandbox must not grant
    // the framed page same-origin access to the embedding app.
    expect(output).toContain('sandbox="allow-scripts allow-presentation"');
    expect(output).not.toContain("allow-same-origin");
    expect(output).toContain('referrerpolicy="strict-origin-when-cross-origin"');
  });

  it("keeps no-referrer for other trusted embed providers", () => {
    const output = sanitizeHtml('<iframe src="https://player.vimeo.com/video/123"></iframe>');

    expect(output).toContain('referrerpolicy="no-referrer"');
  });

  it("uses an origin-only referrer for privacy-enhanced YouTube embeds", () => {
    const output = sanitizeHtml('<iframe src="https://www.youtube-nocookie.com/embed/demo"></iframe>');

    expect(output).toContain('referrerpolicy="strict-origin-when-cross-origin"');
  });

  it("normalizes secure protocol-relative YouTube embeds to HTTPS", () => {
    const output = sanitizeHtml('<iframe src="//www.youtube.com/embed/demo"></iframe>');

    expect(output).toContain('src="https://www.youtube.com/embed/demo"');
    expect(output).toContain('referrerpolicy="strict-origin-when-cross-origin"');
  });

  it("preserves the Tiptap YouTube wrapper marker", () => {
    const output = sanitizeHtml(
      '<div class="youtube-block" data-youtube-video=""><iframe src="https://www.youtube-nocookie.com/embed/demo"></iframe></div>',
    );

    expect(output).toContain('class="youtube-block"');
    expect(output).toContain("data-youtube-video");
  });

    it("passes player.vimeo.com iframes (shared embed list)", () => {
    const output = sanitizeHtml('<iframe src="https://player.vimeo.com/video/123"></iframe>');

    expect(output).toContain('src="https://player.vimeo.com/video/123"');
  });

  it("keeps attachment data attributes on any element (AC-002, SEC-002)", () => {
    const output = sanitizeHtml(
      '<div class="wp-attachment" data-pdf-embed="1" data-file-name="Laporan 2026.pdf" data-file-size="1048576" data-file-mime="application/pdf"><a href="https://api.test/storage/attachments/laporan.pdf">Laporan</a></div>',
    );

    expect(output).toContain('data-file-name="Laporan 2026.pdf"');
    expect(output).toContain('data-file-size="1048576"');
    expect(output).toContain('data-file-mime="application/pdf"');
    expect(output).toContain('data-pdf-embed="1"');
  });
});
