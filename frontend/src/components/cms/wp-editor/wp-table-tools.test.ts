import { describe, expect, it, vi } from "vitest";

import { getTableCommandAvailability, getWpTableCommands, insertWpTable, runWpTableCommand, sanitizeTableSize } from "./wp-table-tools";

import type { Editor } from "@tiptap/react";

describe("wp table tools", () => {
  it("clamps table size for safe insertion", () => {
    expect(sanitizeTableSize(0, 0)).toEqual({ rows: 1, cols: 1 });
    expect(sanitizeTableSize(99, 99)).toEqual({ rows: 20, cols: 10 });
    expect(sanitizeTableSize(Number.NaN, Number.NaN)).toEqual({ rows: 3, cols: 3 });
    expect(sanitizeTableSize(4, 5)).toEqual({ rows: 4, cols: 5 });
  });

  it("exposes complete table command groups", () => {
    expect(getWpTableCommands().map((command) => command.id)).toEqual([
      "add-row-before",
      "add-row-after",
      "delete-row",
      "add-column-before",
      "add-column-after",
      "delete-column",
      "toggle-header-row",
      "toggle-header-column",
      "toggle-header-cell",
      "merge-cells",
      "split-cell",
      "align-left",
      "align-center",
      "align-right",
      "cell-gray",
      "cell-yellow",
      "cell-blue",
      "cell-clear",
      "fix-tables",
      "delete-table",
    ]);
  });

  it("marks table-only commands unavailable outside table", () => {
    const editor = fakeEditor({ inTable: false });

    expect(getTableCommandAvailability(editor)).toEqual(Object.fromEntries(getWpTableCommands().map((command) => [command.id, false])));
  });

  it("runs insert table with sanitized dimensions", () => {
    const editor = fakeEditor({ inTable: false });

    insertWpTable(editor, { rows: 99, cols: 0, withHeaderRow: true });

    expect(editor.__chain.insertTable).toHaveBeenCalledWith({ rows: 20, cols: 1, withHeaderRow: true });
    expect(editor.__chain.run).toHaveBeenCalled();
  });

  it("maps command ids to tiptap table commands", () => {
    const editor = fakeEditor({ inTable: true });

    runWpTableCommand(editor, "add-row-after");
    runWpTableCommand(editor, "toggle-header-cell");
    runWpTableCommand(editor, "cell-yellow");
    runWpTableCommand(editor, "cell-clear");

    expect(editor.__chain.addRowAfter).toHaveBeenCalled();
    expect(editor.__chain.toggleHeaderCell).toHaveBeenCalled();
    expect(editor.__chain.setCellAttribute).toHaveBeenCalledWith("backgroundColor", "#fef9c3");
    expect(editor.__chain.setCellAttribute).toHaveBeenCalledWith("backgroundColor", null);
  });
});

type FakeEditor = Editor & { __chain: Record<string, ReturnType<typeof vi.fn>> };

function fakeEditor({ inTable }: { inTable: boolean }): FakeEditor {
  const chain = {
    focus: vi.fn(() => chain),
    insertTable: vi.fn(() => chain),
    addRowBefore: vi.fn(() => chain),
    addRowAfter: vi.fn(() => chain),
    deleteRow: vi.fn(() => chain),
    addColumnBefore: vi.fn(() => chain),
    addColumnAfter: vi.fn(() => chain),
    deleteColumn: vi.fn(() => chain),
    toggleHeaderRow: vi.fn(() => chain),
    toggleHeaderColumn: vi.fn(() => chain),
    toggleHeaderCell: vi.fn(() => chain),
    mergeCells: vi.fn(() => chain),
    splitCell: vi.fn(() => chain),
    setTextAlign: vi.fn(() => chain),
    setCellAttribute: vi.fn(() => chain),
    fixTables: vi.fn(() => chain),
    deleteTable: vi.fn(() => chain),
    run: vi.fn(() => true),
  };

  return {
    __chain: chain,
    chain: vi.fn(() => chain),
    isActive: vi.fn((name: string) => name === "table" && inTable),
  } as unknown as FakeEditor;
}
