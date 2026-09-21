import { describe, expect, it, vi } from "vitest";

import { buildTableClass, getTableCommandAvailability, getWpTableBorderState, getWpTableCommands, insertWpTable, isWpTableBorderCommandActive, isWpTablePositionCommandActive, isWpTableRadiusCommandActive, parseTableClass, runWpTableCommand, sanitizeTableSize } from "./wp-table-tools";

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
      "align-justify",
      "cell-gray",
      "cell-yellow",
      "cell-blue",
      "cell-clear",
      "border-on",
      "border-off",
      "stripes-on",
      "stripes-off",
      "border-color-default",
      "border-color-gray",
      "border-color-red",
      "border-color-amber",
      "border-color-green",
      "border-color-blue",
      "radius-none",
      "radius-sm",
      "radius-md",
      "radius-lg",
      "pos-full",
      "pos-left",
      "pos-center",
      "pos-right",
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
    runWpTableCommand(editor, "align-justify");

    expect(editor.__chain.addRowAfter).toHaveBeenCalled();
    expect(editor.__chain.toggleHeaderCell).toHaveBeenCalled();
    expect(editor.__chain.setCellAttribute).toHaveBeenCalledWith("backgroundColor", "#fef9c3");
    expect(editor.__chain.setCellAttribute).toHaveBeenCalledWith("backgroundColor", null);
    expect(editor.__chain.setTextAlign).toHaveBeenCalledWith("justify");
  });
});

describe("wp table border state", () => {
  it("parses the bordered+striped default when no variant classes exist", () => {
    expect(parseTableClass(null)).toEqual({ bordered: true, stripes: true, borderColor: "default", position: "full", radius: "none" });
    expect(parseTableClass("")).toEqual({ bordered: true, stripes: true, borderColor: "default", position: "full", radius: "none" });
    expect(getWpTableBorderState(fakeEditor({ inTable: true }))).toEqual({
      bordered: true,
      stripes: true,
      borderColor: "default",
      position: "full",
      radius: "none",
    });
  });

  it("round-trips variant classes through build/parse", () => {
    const state = { bordered: false, stripes: false, borderColor: "red" as const, position: "center" as const, radius: "lg" as const };

    expect(parseTableClass(buildTableClass(state))).toEqual(state);
    expect(buildTableClass({ bordered: true, stripes: true, borderColor: "default", position: "full", radius: "none" })).toBeNull();
  });

  it("round-trips every radius preset through build/parse", () => {
    for (const radius of ["sm", "md", "lg"] as const) {
      const state = { bordered: true, stripes: true, borderColor: "default" as const, position: "full" as const, radius };

      expect(parseTableClass(buildTableClass(state))).toEqual(state);
    }
    expect(parseTableClass("wp-table--radius-md").radius).toBe("md");
  });

  it("falls back to square corners for unknown radius classes", () => {
    expect(parseTableClass("wp-table--radius-xl").radius).toBe("none");
  });

  it("activates exactly one radius command per state", () => {
    const state = { bordered: true, stripes: true, borderColor: "default" as const, position: "full" as const, radius: "md" as const };
    const commands = getWpTableCommands().filter((command) => command.group === "radius");
    const active = commands.filter((command) => isWpTableRadiusCommandActive(command.id, state));

    expect(active.map((command) => command.id)).toEqual(["radius-md"]);
    expect(isWpTableRadiusCommandActive("pos-full", state)).toBe(false);
  });

  it("falls back to the default color for unknown color classes", () => {
    expect(parseTableClass("wp-table--border-pink").borderColor).toBe("default");
  });
});

describe("wp table border commands", () => {
  it("writes variant classes via updateAttributes on the table node", () => {
    const editor = fakeEditor({ inTable: true });

    runWpTableCommand(editor, "border-off");

    expect(editor.__chain.updateAttributes).toHaveBeenCalledWith("table", { tableClass: "wp-table--borderless" });
    expect(editor.__chain.run).toHaveBeenCalled();
  });

  it("merges border patches onto the table's current state", () => {
    const editor = fakeEditor({ inTable: true, tableClass: "wp-table--borderless" });

    runWpTableCommand(editor, "stripes-off");

    expect(editor.__chain.updateAttributes).toHaveBeenCalledWith("table", {
      tableClass: "wp-table--borderless wp-table--stripes-none",
    });
  });

  it("clears the class attribute when the state returns to default", () => {
    const editor = fakeEditor({ inTable: true, tableClass: "wp-table--borderless" });

    runWpTableCommand(editor, "border-on");

    expect(editor.__chain.updateAttributes).toHaveBeenCalledWith("table", { tableClass: null });

    const colorEditor = fakeEditor({ inTable: true, tableClass: "wp-table--border-red" });

    runWpTableCommand(colorEditor, "border-color-default");

    expect(colorEditor.__chain.updateAttributes).toHaveBeenCalledWith("table", { tableClass: null });
  });
});

describe("isWpTableBorderCommandActive", () => {
  it("reflects the parsed table state on border buttons", () => {
    const state = parseTableClass("wp-table--stripes-none wp-table--border-amber");

    expect(isWpTableBorderCommandActive("border-on", state)).toBe(true);
    expect(isWpTableBorderCommandActive("border-off", state)).toBe(false);
    expect(isWpTableBorderCommandActive("stripes-off", state)).toBe(true);
    expect(isWpTableBorderCommandActive("stripes-on", state)).toBe(false);
    expect(isWpTableBorderCommandActive("border-color-amber", state)).toBe(true);
    expect(isWpTableBorderCommandActive("border-color-red", state)).toBe(false);
    expect(isWpTableBorderCommandActive("border-color-default", state)).toBe(false);
    expect(isWpTableBorderCommandActive("cell-gray", state)).toBe(false);
  });
});

describe("wp table position commands", () => {
  it("writes position classes via updateAttributes on the table node", () => {
    const editor = fakeEditor({ inTable: true });

    runWpTableCommand(editor, "pos-center");

    expect(editor.__chain.updateAttributes).toHaveBeenCalledWith("table", { tableClass: "wp-table--center" });
  });

  it("keeps other variants when changing position", () => {
    const editor = fakeEditor({ inTable: true, tableClass: "wp-table--borderless wp-table--border-red" });

    runWpTableCommand(editor, "pos-right");

    expect(editor.__chain.updateAttributes).toHaveBeenCalledWith("table", {
      tableClass: "wp-table--borderless wp-table--border-red wp-table--right",
    });
  });

  it("clears the class attribute when returning to full width", () => {
    const editor = fakeEditor({ inTable: true, tableClass: "wp-table--left" });

    runWpTableCommand(editor, "pos-full");

    expect(editor.__chain.updateAttributes).toHaveBeenCalledWith("table", { tableClass: null });
  });

  it("marks position buttons active from the parsed state", () => {
    const state = parseTableClass("wp-table--center");

    expect(isWpTablePositionCommandActive("pos-center", state)).toBe(true);
    expect(isWpTablePositionCommandActive("pos-full", state)).toBe(false);
    expect(isWpTablePositionCommandActive("pos-left", state)).toBe(false);
    expect(isWpTablePositionCommandActive("pos-right", state)).toBe(false);
    expect(isWpTablePositionCommandActive("border-on", state)).toBe(false);

    const full = parseTableClass(null);
    expect(isWpTablePositionCommandActive("pos-full", full)).toBe(true);
  });
});

type FakeEditor = Editor & { __chain: Record<string, ReturnType<typeof vi.fn>> };

function fakeEditor({ inTable, tableClass }: { inTable: boolean; tableClass?: string | null }): FakeEditor {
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
    updateAttributes: vi.fn(() => chain),
    fixTables: vi.fn(() => chain),
    deleteTable: vi.fn(() => chain),
    run: vi.fn(() => true),
  };

  return {
    __chain: chain,
    chain: vi.fn(() => chain),
    isActive: vi.fn((name: string) => name === "table" && inTable),
    getAttributes: vi.fn(() => ({ tableClass: tableClass ?? null })),
  } as unknown as FakeEditor;
}
