import { describe, expect, it } from "vitest";

import { normalizeEditorLinkHref } from "./wp-link-tools";

describe("normalizeEditorLinkHref", () => {
  it("passes safe schemes, anchors and relative paths through", () => {
    expect(normalizeEditorLinkHref("https://pn-tanahgrogot.go.id/halaman/x")).toBe(
      "https://pn-tanahgrogot.go.id/halaman/x",
    );
    expect(normalizeEditorLinkHref("http://example.com")).toBe("http://example.com");
    expect(normalizeEditorLinkHref("mailto:humas@pn-tanahgrogot.go.id")).toBe(
      "mailto:humas@pn-tanahgrogot.go.id",
    );
    expect(normalizeEditorLinkHref("tel:+62543 21012")).toBe("tel:+62543 21012");
    expect(normalizeEditorLinkHref("#pasal-2")).toBe("#pasal-2");
    expect(normalizeEditorLinkHref("/halaman/profil-layanan")).toBe("/halaman/profil-layanan");
  });

  it("trims whitespace", () => {
    expect(normalizeEditorLinkHref("  https://example.com  ")).toBe("https://example.com");
  });

  it("prefixes bare domains with https", () => {
    expect(normalizeEditorLinkHref("pn-tanahgrogot.go.id")).toBe("https://pn-tanahgrogot.go.id");
    expect(normalizeEditorLinkHref("example.com/halaman")).toBe("https://example.com/halaman");
  });

  it("rejects empty and unsafe values", () => {
    expect(normalizeEditorLinkHref("")).toBeNull();
    expect(normalizeEditorLinkHref("   ")).toBeNull();
    expect(normalizeEditorLinkHref("javascript:alert(1)")).toBeNull();
    expect(normalizeEditorLinkHref("data:text/html,<script>")).toBeNull();
    expect(normalizeEditorLinkHref("beberapa kata biasa")).toBeNull();
  });
});
