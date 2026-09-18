import { describe, expect, it, vi } from "vitest";

import { applyWpTextCase, transformCaseText, WP_TEXT_CASE_MODES } from "./wp-text-case";

import type { Editor } from "@tiptap/react";

describe("wp text case transforms", () => {
  it("lists the five case modes", () => {
    expect(WP_TEXT_CASE_MODES.map((mode) => mode.value)).toEqual([
      "sentence",
      "upper",
      "lower",
      "capitalize",
      "toggle",
    ]);
  });

  it("uppercases and lowercases", () => {
    expect(transformCaseText("Visi dan Misi", "upper")).toBe("VISI DAN MISI");
    expect(transformCaseText("Visi dan Misi", "lower")).toBe("visi dan misi");
  });

  it("capitalizes each word and folds the rest to lowercase", () => {
    expect(transformCaseText("pelayanan HUKUM publik", "capitalize")).toBe("Pelayanan Hukum Publik");
    expect(transformCaseText("pengadilan negeri (kelas II)", "capitalize")).toBe(
      "Pengadilan Negeri (Kelas Ii)",
    );
  });

  it("sentence-cases across punctuation and newlines", () => {
    expect(
      transformCaseText("visi dan MISI. tujuan kedua! lanjut\nparagraf baru", "sentence"),
    ).toBe("Visi dan misi. Tujuan kedua! Lanjut\nParagraf baru");
  });

  it("toggles the case of every letter and leaves non-letters alone", () => {
    expect(transformCaseText("Hello World 123", "toggle")).toBe("hELLO wORLD 123");
  });

  it("leaves already-transformed text unchanged", () => {
    expect(transformCaseText("VISI", "upper")).toBe("VISI");
    expect(transformCaseText("visi", "lower")).toBe("visi");
  });
});

type FakeNode = { isText: true; text: string; marks: readonly unknown[] };

function fakeCaseEditor({
  from,
  to,
  textNodes,
}: {
  from: number;
  to: number;
  textNodes: Array<{ text: string; pos: number; marks?: readonly unknown[] }>;
}) {
  const replaceCalls: Array<{ from: number; to: number; text: string; marks: readonly unknown[] }> = [];
  const tr = {
    replaceWith: vi.fn((start: number, end: number, node: { text: string; marks: readonly unknown[] }) => {
      replaceCalls.push({ from: start, to: end, text: node.text, marks: node.marks });
    }),
  };
  const dispatch = vi.fn();
  const editor = {
    state: {
      selection: { from, to, empty: from === to },
      doc: {
        nodesBetween: (_from: number, _to: number, callback: (node: FakeNode, pos: number) => void) => {
          for (const node of textNodes) {
            callback({ isText: true, text: node.text, marks: node.marks ?? [] }, node.pos);
          }
        },
      },
      schema: {
        text: (text: string, marks?: readonly unknown[]) => ({ text, marks: marks ?? [] }),
      },
      tr,
    },
    view: { dispatch },
  } as unknown as Editor;
  return { editor, replaceCalls, tr, dispatch };
}

describe("applyWpTextCase", () => {
  it("returns false when the selection is empty", () => {
    const { editor } = fakeCaseEditor({ from: 3, to: 3, textNodes: [] });

    expect(applyWpTextCase(editor, "upper")).toBe(false);
  });

  it("rewrites each text node, re-attaching its marks, last range first", () => {
    const { editor, replaceCalls } = fakeCaseEditor({
      from: 1,
      to: 20,
      textNodes: [
        { text: "abc", pos: 1, marks: ["bold"] },
        { text: "def", pos: 7 },
      ],
    });

    expect(applyWpTextCase(editor, "upper")).toBe(true);
    expect(replaceCalls).toEqual([
      { from: 7, to: 10, text: "DEF", marks: [] },
      { from: 1, to: 4, text: "ABC", marks: ["bold"] },
    ]);
  });

  it("clamps nodes that only partly sit inside the selection", () => {
    const { editor, replaceCalls } = fakeCaseEditor({
      from: 2,
      to: 12,
      textNodes: [{ text: "abcdefgh", pos: 1 }],
    });

    expect(applyWpTextCase(editor, "upper")).toBe(true);
    expect(replaceCalls).toEqual([{ from: 2, to: 9, text: "BCDEFGH", marks: [] }]);
  });

  it("skips nodes the transform would not change and dispatches one transaction", () => {
    const { editor, replaceCalls, tr, dispatch } = fakeCaseEditor({
      from: 1,
      to: 12,
      textNodes: [
        { text: "ABC", pos: 1 },
        { text: "def", pos: 6 },
      ],
    });

    expect(applyWpTextCase(editor, "upper")).toBe(true);
    expect(replaceCalls).toEqual([{ from: 6, to: 9, text: "DEF", marks: [] }]);
    expect(dispatch).toHaveBeenCalledExactlyOnceWith(tr);
  });
});
