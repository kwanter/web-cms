import { describe, expect, it, vi } from "vitest";

import {
  duplicateWpBlock,
  getWpToolbarBlockType,
  getWpToolbarFontFamily,
  getWpToolbarHeadingLevel,
  WP_FONT_FAMILIES,
} from "@/components/cms/wp-editor/wp-inline-toolbar-state";

import type { Editor } from "@tiptap/react";

describe("getWpToolbarBlockType", () => {
  it("reports heading level two when the current selection is inside H2", () => {
    const editor = {
      isActive: (name: string, attrs?: { level?: number }) => name === "heading" && attrs?.level === 2,
    };

    expect(getWpToolbarBlockType(editor)).toBe("heading-2");
  });

  it("reports heading level three when the current selection is inside H3", () => {
    const editor = {
      isActive: (name: string, attrs?: { level?: number }) => name === "heading" && attrs?.level === 3,
    };

    expect(getWpToolbarBlockType(editor)).toBe("heading-3");
  });

  it.each([4, 5, 6] as const)("reports heading level %i when the current selection is inside it", (level) => {
    const editor = {
      isActive: (name: string, attrs?: { level?: number }) => name === "heading" && attrs?.level === level,
    };

    expect(getWpToolbarBlockType(editor)).toBe(`heading-${level}`);
  });

  it("falls back to paragraph when no heading is active", () => {
    const editor = {
      isActive: () => false,
    };

    expect(getWpToolbarBlockType(editor)).toBe("paragraph");
  });
});

describe("getWpToolbarHeadingLevel", () => {
  it("maps the paragraph sentinel to null", () => {
    expect(getWpToolbarHeadingLevel("paragraph")).toBeNull();
  });

  it.each([2, 3, 4, 5, 6] as const)("maps the heading-%i block type back to its level", (level) => {
    expect(getWpToolbarHeadingLevel(`heading-${level}`)).toBe(level);
  });
});

describe("getWpToolbarFontFamily", () => {
  it("reports the active font family", () => {
    const editor = {
      getAttributes: () => ({ fontFamily: "Arial, sans-serif" }),
    };

    expect(getWpToolbarFontFamily(editor)).toBe("Arial, sans-serif");
  });

  it("falls back to default when no font family is set", () => {
    const editor = {
      getAttributes: () => ({}),
    };

    expect(getWpToolbarFontFamily(editor)).toBe("default");
  });
});

describe("WP_FONT_FAMILIES", () => {
  it("offers the operator-requested fonts with a default sentinel", () => {
    const labels = WP_FONT_FAMILIES.map((font) => font.label);

    expect(labels).toContain("Font Default");
    expect(labels).toContain("Times New Roman");
    expect(labels).toContain("Arial");
  });
});

describe("duplicateWpBlock", () => {
  function fakeEditor(depth: number) {
    const chain = {
      focus: vi.fn(() => chain),
      insertContentAt: vi.fn(() => chain),
      run: vi.fn(() => true),
    };

    return {
      __chain: chain,
      chain: vi.fn(() => chain),
      state: {
        selection: {
          $from: {
            depth,
            before: (d: number) => d,
            after: (d: number) => 100 + d,
            node: (d: number) => ({
              toJSON: () => ({ type: "paragraph", content: [{ type: "text", text: `block-at-${d}` }] }),
            }),
          },
        },
      },
    } as unknown as Editor & { __chain: Record<string, ReturnType<typeof vi.fn>> };
  }

  it("inserts a copy of the top-level block right after it", () => {
    const editor = fakeEditor(1);

    const result = duplicateWpBlock(editor);

    expect(result).toBe(true);
    expect(editor.__chain.insertContentAt).toHaveBeenCalledWith(101, {
      type: "paragraph",
      content: [{ type: "text", text: "block-at-1" }],
    });
    expect(editor.__chain.run).toHaveBeenCalled();
  });

  it("does nothing when the selection has no top-level block", () => {
    const editor = fakeEditor(0);

    const result = duplicateWpBlock(editor);

    expect(result).toBe(false);
    expect(editor.__chain.insertContentAt).not.toHaveBeenCalled();
  });
});
