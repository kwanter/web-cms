import { describe, expect, it } from "vitest";

import { sanitizeHtml } from "./sanitize-html";

describe("sanitizeHtml security regression", () => {
  it("removes raw-text script payloads", () => {
    const output = sanitizeHtml('<xmp><script>alert("xss")</script></xmp><p>safe</p>');

    expect(output).not.toContain("<script");
    expect(output).toContain("<p>safe</p>");
  });

  it.each([
    "https://evil.test/embed",
    "https://www.youtube.com.evil.test/embed/vBiiAQdSujs",
    "http://www.youtube.com/embed/vBiiAQdSujs",
    "https:/www.youtube.com/embed/vBiiAQdSujs",
    "https://user@www.youtube.com/embed/vBiiAQdSujs",
    "https://www.youtube.com:8443/embed/vBiiAQdSujs",
  ])("drops untrusted iframe source %s", (src) => {
    const output = sanitizeHtml(`<iframe src="${src}"></iframe><p>safe</p>`);

    expect(output).not.toContain("iframe");
    expect(output).toContain("<p>safe</p>");
  });

  it("overrides author-supplied sandbox and referrer restrictions for YouTube players", () => {
    const output = sanitizeHtml(
      '<iframe src="https://www.youtube.com/embed/demo" sandbox="allow-popups allow-top-navigation" referrerpolicy="no-referrer"></iframe>',
    );

    expect(output).toContain('src="https://www.youtube.com/embed/demo"');
    expect(output).toContain('sandbox="allow-scripts allow-presentation allow-same-origin"');
    expect(output).toContain('referrerpolicy="strict-origin-when-cross-origin"');
  });

  it.each([
    "https://player.vimeo.com/video/123",
    "https://www.youtube.com/watch?v=vBiiAQdSujs",
  ])("keeps the restrictive sandbox and no referrer for %s", (src) => {
    const output = sanitizeHtml(
      `<iframe src="${src}" sandbox="allow-same-origin allow-scripts" referrerpolicy="unsafe-url"></iframe>`,
    );

    expect(output).toContain('sandbox="allow-scripts allow-presentation"');
    expect(output).not.toContain("allow-same-origin");
    expect(output).toContain('referrerpolicy="no-referrer"');
  });

  it("preserves the player origin and sends an origin-only referrer for privacy-enhanced YouTube embeds", () => {
    const src = "https://www.youtube-nocookie.com/embed/vBiiAQdSujs?rel=1";
    const output = sanitizeHtml(`<iframe src="${src}"></iframe>`);

    expect(output).toContain(`src="${src}"`);
    expect(output).toContain('sandbox="allow-scripts allow-presentation allow-same-origin"');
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
