import type { Editor } from "@tiptap/react";

export type WpTableCommandId =
  | "add-row-before"
  | "add-row-after"
  | "delete-row"
  | "add-column-before"
  | "add-column-after"
  | "delete-column"
  | "toggle-header-row"
  | "toggle-header-column"
  | "toggle-header-cell"
  | "merge-cells"
  | "split-cell"
  | "align-left"
  | "align-center"
  | "align-right"
  | "cell-gray"
  | "cell-yellow"
  | "cell-blue"
  | "cell-clear"
  | "border-on"
  | "border-off"
  | "stripes-on"
  | "stripes-off"
  | "border-color-default"
  | "border-color-gray"
  | "border-color-red"
  | "border-color-amber"
  | "border-color-green"
  | "border-color-blue"
  | "fix-tables"
  | "delete-table";

export type WpTableCommand = {
  id: WpTableCommandId;
  label: string;
  group: "rows" | "columns" | "headers" | "cells" | "align" | "color" | "border" | "danger";
};

export type WpTableSize = {
  rows: number;
  cols: number;
};

export type WpTableBorderColor = "default" | "gray" | "red" | "amber" | "green" | "blue";

/** Border/stripes state of one table, derived from its wp-table--* classes. */
export type WpTableBorderState = {
  bordered: boolean;
  stripes: boolean;
  borderColor: WpTableBorderColor;
};

/** Default look matches the published .article-body table styles. */
export const WP_TABLE_DEFAULT_BORDER_STATE: WpTableBorderState = {
  bordered: true,
  stripes: true,
  borderColor: "default",
};

export const WP_TABLE_BORDER_COLORS: Array<{ id: WpTableBorderColor; label: string }> = [
  { id: "default", label: "Auto" },
  { id: "gray", label: "Gray" },
  { id: "red", label: "Red" },
  { id: "amber", label: "Amber" },
  { id: "green", label: "Green" },
  { id: "blue", label: "Blue" },
];

const BORDER_COLOR_CLASS_PREFIX = "wp-table--border-";

export function parseTableClass(tableClass: string | null | undefined): WpTableBorderState {
  const classes = (tableClass ?? "").split(/\s+/).filter(Boolean);

  const colorClass = classes.find((cls) => cls.startsWith(BORDER_COLOR_CLASS_PREFIX));
  const borderColor = (colorClass?.slice(BORDER_COLOR_CLASS_PREFIX.length) ?? "default") as WpTableBorderColor;

  return {
    bordered: !classes.includes("wp-table--borderless"),
    stripes: !classes.includes("wp-table--stripes-none"),
    borderColor: WP_TABLE_BORDER_COLORS.some((color) => color.id === borderColor)
      ? borderColor
      : "default",
  };
}

export function buildTableClass(state: WpTableBorderState): string | null {
  const classes: string[] = [];
  if (!state.bordered) classes.push("wp-table--borderless");
  if (!state.stripes) classes.push("wp-table--stripes-none");
  if (state.borderColor !== "default") classes.push(`${BORDER_COLOR_CLASS_PREFIX}${state.borderColor}`);
  return classes.length > 0 ? classes.join(" ") : null;
}

export const WP_TABLE_PRESETS: WpTableSize[] = [
  { rows: 2, cols: 2 },
  { rows: 3, cols: 3 },
  { rows: 4, cols: 4 },
  { rows: 5, cols: 5 },
];

const TABLE_COMMANDS: WpTableCommand[] = [
  { id: "add-row-before", label: "Row before", group: "rows" },
  { id: "add-row-after", label: "Row after", group: "rows" },
  { id: "delete-row", label: "Delete row", group: "rows" },
  { id: "add-column-before", label: "Column before", group: "columns" },
  { id: "add-column-after", label: "Column after", group: "columns" },
  { id: "delete-column", label: "Delete column", group: "columns" },
  { id: "toggle-header-row", label: "Header row", group: "headers" },
  { id: "toggle-header-column", label: "Header column", group: "headers" },
  { id: "toggle-header-cell", label: "Header cell", group: "headers" },
  { id: "merge-cells", label: "Merge", group: "cells" },
  { id: "split-cell", label: "Split", group: "cells" },
  { id: "align-left", label: "Left", group: "align" },
  { id: "align-center", label: "Center", group: "align" },
  { id: "align-right", label: "Right", group: "align" },
  { id: "cell-gray", label: "Gray", group: "color" },
  { id: "cell-yellow", label: "Yellow", group: "color" },
  { id: "cell-blue", label: "Blue", group: "color" },
  { id: "cell-clear", label: "Clear", group: "color" },
  { id: "border-on", label: "Borders on", group: "border" },
  { id: "border-off", label: "No borders", group: "border" },
  { id: "stripes-on", label: "Stripes on", group: "border" },
  { id: "stripes-off", label: "Stripes off", group: "border" },
  ...WP_TABLE_BORDER_COLORS.map((color) => ({
    id: `border-color-${color.id}` as WpTableCommandId,
    label: color.label,
    group: "border" as const,
  })),
  { id: "fix-tables", label: "Repair", group: "danger" },
  { id: "delete-table", label: "Delete table", group: "danger" },
];

function clampInteger(value: number, fallback: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return fallback;
  return Math.min(Math.max(Math.trunc(value), min), max);
}

export function sanitizeTableSize(rows: number, cols: number): WpTableSize {
  return {
    rows: clampInteger(rows, 3, 1, 20),
    cols: clampInteger(cols, 3, 1, 10),
  };
}

export function getWpTableCommands(): WpTableCommand[] {
  return TABLE_COMMANDS;
}

/** Border/stripes state of the table the caret is currently in. */
export function getWpTableBorderState(editor: Editor): WpTableBorderState {
  const attributes = editor.getAttributes("table") as { tableClass?: string | null };
  return parseTableClass(attributes.tableClass);
}

/** Whether a border-group toolbar button should render active for this state. */
export function isWpTableBorderCommandActive(
  commandId: WpTableCommandId,
  state: WpTableBorderState,
): boolean {
  if (commandId === "border-on") return state.bordered;
  if (commandId === "border-off") return !state.bordered;
  if (commandId === "stripes-on") return state.stripes;
  if (commandId === "stripes-off") return !state.stripes;
  if (commandId.startsWith("border-color-")) {
    return state.borderColor === (commandId.slice("border-color-".length) as WpTableBorderColor);
  }
  return false;
}

function applyWpTableBorderPatch(editor: Editor, patch: Partial<WpTableBorderState>): boolean {
  const next = { ...getWpTableBorderState(editor), ...patch };
  return tableChain(editor).updateAttributes("table", { tableClass: buildTableClass(next) }).run();
}

export function getTableCommandAvailability(editor: Editor): Record<WpTableCommandId, boolean> {
  const inTable = editor.isActive("table");

  return Object.fromEntries(TABLE_COMMANDS.map((command) => [command.id, inTable])) as Record<WpTableCommandId, boolean>;
}

type TableCommandChain = ReturnType<Editor["chain"]> & Record<string, (...args: unknown[]) => TableCommandChain>;

function tableChain(editor: Editor): TableCommandChain {
  return editor.chain().focus() as TableCommandChain;
}

export function insertWpTable(editor: Editor, options: { rows: number; cols: number; withHeaderRow?: boolean }): boolean {
  const size = sanitizeTableSize(options.rows, options.cols);
  return tableChain(editor).insertTable({ ...size, withHeaderRow: options.withHeaderRow ?? true }).run();
}

export function runWpTableCommand(editor: Editor, command: WpTableCommandId): boolean {
  const chain = tableChain(editor);

  if (command === "add-row-before") return chain.addRowBefore().run();
  if (command === "add-row-after") return chain.addRowAfter().run();
  if (command === "delete-row") return chain.deleteRow().run();
  if (command === "add-column-before") return chain.addColumnBefore().run();
  if (command === "add-column-after") return chain.addColumnAfter().run();
  if (command === "delete-column") return chain.deleteColumn().run();
  if (command === "toggle-header-row") return chain.toggleHeaderRow().run();
  if (command === "toggle-header-column") return chain.toggleHeaderColumn().run();
  if (command === "toggle-header-cell") return chain.toggleHeaderCell().run();
  if (command === "merge-cells") return chain.mergeCells().run();
  if (command === "split-cell") return chain.splitCell().run();
  if (command === "align-left") return chain.setTextAlign("left").run();
  if (command === "align-center") return chain.setTextAlign("center").run();
  if (command === "align-right") return chain.setTextAlign("right").run();
  if (command === "cell-gray") return chain.setCellAttribute("backgroundColor", "#f1f5f9").run();
  if (command === "cell-yellow") return chain.setCellAttribute("backgroundColor", "#fef9c3").run();
  if (command === "cell-blue") return chain.setCellAttribute("backgroundColor", "#dbeafe").run();
  if (command === "cell-clear") return chain.setCellAttribute("backgroundColor", null).run();
  if (command === "border-on") return applyWpTableBorderPatch(editor, { bordered: true });
  if (command === "border-off") return applyWpTableBorderPatch(editor, { bordered: false });
  if (command === "stripes-on") return applyWpTableBorderPatch(editor, { stripes: true });
  if (command === "stripes-off") return applyWpTableBorderPatch(editor, { stripes: false });
  if (command.startsWith("border-color-")) {
    return applyWpTableBorderPatch(editor, {
      borderColor: command.slice("border-color-".length) as WpTableBorderColor,
    });
  }
  if (command === "fix-tables") return chain.fixTables().run();
  return chain.deleteTable().run();
}
