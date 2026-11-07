import { describe, expect, it } from "vitest";

import { sanitizeHtml } from "./sanitize-html";

// The WP editor stores crop/style choices as data-* attributes because the
// backend purifier (HTMLPurifier "post-content" profile) strips the matching
// inline style declarations on save. Public pages must rebuild that style at
// render time, otherwise every photo falls back to its natural aspect ratio
// and staff grids look uneven.
describe("sanitizeHtml image style metadata", () => {
  it("rebuilds the inline style the backend purifier strips", () => {
    const output = sanitizeHtml(
      '<img src="/storage/posts/editor/staff.jpg" alt="Staff" width="300" class="aligncenter" data-aspect-ratio="3 / 4" data-object-fit="contain" data-object-position="center" data-border-radius="16px" />',
    );

    expect(output).toMatch(/aspect-ratio:\s*3\s*\/\s*4/);
    expect(output).toMatch(/object-fit:\s*contain/);
    expect(output).toMatch(/object-position:\s*center/);
    expect(output).toMatch(/border-radius:\s*16px/);
    // data-* stay: they remain the stored source of truth for the editor.
    expect(output).toContain('data-aspect-ratio="3 / 4"');
    expect(output).toContain('data-object-fit="contain"');
  });

  it("leaves metadata-free images untouched", () => {
    const output = sanitizeHtml('<img src="/storage/plain.jpg" alt="Plain" />');

    expect(output).not.toContain("style=");
  });

  it("keeps an authored image height as an inline style", () => {
    const output = sanitizeHtml('<img src="/storage/tall.jpg" alt="Tall" width="300" height="200" style="height: 200px;" />');

    expect(output).toMatch(/height:\s*200px/);
  });

  it("merges generated declarations into an existing inline style", () => {
    const output = sanitizeHtml('<img src="/x.jpg" alt="X" style="color:#ff0000" data-border-radius="16px" />');

    expect(output).toMatch(/color:\s*#ff0000/);
    expect(output).toMatch(/border-radius:\s*16px/);
  });

  it("keeps an author-set inline declaration over the data-* value", () => {
    const output = sanitizeHtml('<img src="/x.jpg" alt="X" style="object-fit: cover" data-object-fit="contain" />');

    expect(output).toMatch(/object-fit:\s*cover/);
    expect(output).not.toContain("object-fit: contain");
  });

  it("drops unsafe metadata values instead of emitting them", () => {
    const output = sanitizeHtml(
      '<img src="/x.jpg" alt="X" data-border-radius="url(javascript:alert(1))" data-aspect-ratio="4 / 3; background: red" />',
    );

    expect(output).not.toContain("style=");
  });
});
