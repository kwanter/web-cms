import { describe, expect, it } from "vitest";

import { sanitizeHtml } from "./sanitize-html";

// Nested lists and "start from N" numbering only survive to the public page if
// the render-side allowlist keeps the attributes the editor writes. The
// backend purifier ("post-content" profile) mirrors this contract on save.
describe("sanitizeHtml list formatting", () => {
  it("keeps the start attribute that sets the first number", () => {
    expect(sanitizeHtml('<ol start="5"><li><p>satu</p></li></ol>')).toContain('<ol start="5">');
  });

  it("keeps nested lists inside a list item", () => {
    const output = sanitizeHtml(
      '<ul><li><p>induk</p><ol start="3"><li><p>anak</p></li></ol></li></ul>',
    );
    const doc = new DOMParser().parseFromString(output, "text/html");
    const nested = doc.querySelector("ul > li > ol");

    expect(nested).not.toBeNull();
    expect(nested?.getAttribute("start")).toBe("3");
    expect(nested?.textContent).toBe("anak");
  });

  it("keeps the marker type attribute used by pasted alpha or roman lists", () => {
    expect(sanitizeHtml('<ol type="a"><li><p>satu</p></li></ol>')).toContain('type="a"');
  });
});
