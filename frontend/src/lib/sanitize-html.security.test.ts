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

  it("forces sandbox and referrer policy on trusted iframes", () => {
    const output = sanitizeHtml('<iframe src="https://www.youtube.com/embed/demo"></iframe>');

    expect(output).toContain('src="https://www.youtube.com/embed/demo"');
    // allow-same-origin is intentionally absent — sandbox must not grant
    // the framed page same-origin access to the embedding app.
    expect(output).toContain('sandbox="allow-scripts allow-presentation"');
    expect(output).not.toContain("allow-same-origin");
    expect(output).toContain('referrerpolicy="no-referrer"');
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
