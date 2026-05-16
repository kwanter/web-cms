import { describe, expect, it } from "vitest";

import { getWpToolbarBlockType } from "@/components/cms/wp-editor/wp-inline-toolbar-state";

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

  it("falls back to paragraph when no heading is active", () => {
    const editor = {
      isActive: () => false,
    };

    expect(getWpToolbarBlockType(editor)).toBe("paragraph");
  });
});
