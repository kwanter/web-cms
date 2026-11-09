"use client";

import {
  AlignCenter,
  AlignHorizontalJustifyCenter,
  AlignHorizontalJustifyEnd,
  AlignHorizontalJustifyStart,
  AlignLeft,
  AlignRight,
  Ban,
  Bold,
  Copy,
  CircleDashed,
  Columns3,
  Frame,
  Grid2X2Plus,
  Heading2,
  Heading3,
  ImageIcon,
  IndentDecrease,
  IndentIncrease,
  Italic,
  Link2,
  Link2Off,
  List,
  ListOrdered,
  ListRestart,
  Merge,
  MinusSquare,
  PaintBucket,
  PlusSquare,
  Quote,
  Redo2,
  Rows3,
  SeparatorHorizontal,
  Split,
  SquareDashed,
  StretchHorizontal,
  Table2,
  FileText,
  Images,
  TextAlignJustify,
  Trash2,
  Undo2,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { getActiveGalleryRange } from "@/components/cms/wp-editor/wp-gallery-node";
import {
  duplicateWpBlock,
  getWpToolbarBlockType,
  getWpToolbarFontFamily,
  getWpToolbarFontSize,
  getWpToolbarHeadingLevel,
  getWpToolbarListOutline,
  getWpToolbarListStart,
  type WpToolbarBlockType,
  WP_FONT_FAMILIES,
  WP_FONT_SIZES,
  WP_TOOLBAR_HEADING_LEVELS,
} from "@/components/cms/wp-editor/wp-inline-toolbar-state";
import { normalizeEditorLinkHref } from "@/components/cms/wp-editor/wp-link-tools";
import {
  getTableCommandAvailability,
  getWpTableBorderState,
  getWpTableCommands,
  insertWpTable,
  isWpTableBorderCommandActive,
  isWpTablePositionCommandActive,
  isWpTableRadiusCommandActive,
  runWpTableCommand,
  WP_TABLE_PRESETS,
} from "@/components/cms/wp-editor/wp-table-tools";
import {
  applyWpTextCase,
  type WpTextCaseMode,
  WP_TEXT_CASE_MODES,
} from "@/components/cms/wp-editor/wp-text-case";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

import type { WpTableCommand } from "@/components/cms/wp-editor/wp-table-tools";
import type { Editor } from "@tiptap/react";

function ToolButton({ label, active, disabled, onClick, children }: { label: string; active?: boolean; disabled?: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <Button aria-label={label} className={`h-8 shrink-0 px-2 ${active ? "bg-slate-900 text-white hover:bg-slate-800" : "text-slate-600 hover:bg-slate-100 hover:text-slate-950"}`} disabled={disabled} size="sm" title={label} type="button" variant="ghost" onClick={onClick}>
      {children}
    </Button>
  );
}

function useToolbarTick(editor: Editor | null) {
  const [, setTick] = useState(0);

  useEffect(() => {
    if (!editor) return;

    const rerender = () => setTick((current) => current + 1);
    editor.on("selectionUpdate", rerender);
    editor.on("transaction", rerender);
    editor.on("update", rerender);

    return () => {
      editor.off("selectionUpdate", rerender);
      editor.off("transaction", rerender);
      editor.off("update", rerender);
    };
  }, [editor]);
}

function setBlockType(editor: Editor, value: WpToolbarBlockType) {
  const level = getWpToolbarHeadingLevel(value);

  if (level === null) {
    editor.chain().focus().setParagraph().run();
    return;
  }

  editor.chain().focus().setHeading({ level }).run();
}

function TableToolbar({ editor }: { editor: Editor }) {
  const availability = getTableCommandAvailability(editor);
  const borderState = getWpTableBorderState(editor);
  const groups: Array<{ label: string; id: WpTableCommand["group"] }> = [
    { label: "Rows", id: "rows" },
    { label: "Columns", id: "columns" },
    { label: "Headers", id: "headers" },
    { label: "Cells", id: "cells" },
    { label: "Text align", id: "align" },
    { label: "Color", id: "color" },
    { label: "Border", id: "border" },
    { label: "Roundness", id: "radius" },
    { label: "Position", id: "position" },
    { label: "Table", id: "danger" },
  ];

  return (
    <div className="mt-1 flex max-w-full min-w-0 flex-wrap items-center gap-2 rounded-xl border border-blue-100 bg-blue-50/60 p-1 text-xs">
      <span className="sticky left-0 z-10 flex shrink-0 items-center rounded-lg bg-blue-100 px-2 font-semibold text-blue-700">Table tools</span>
      {groups.map((group) => (
        <div key={group.id} className="flex shrink-0 items-center gap-1 rounded-lg bg-white/80 px-1 py-1">
          <span className="px-1 text-[10px] font-semibold uppercase tracking-wide text-slate-400">{group.label}</span>
          {getWpTableCommands().filter((command) => command.group === group.id).map((command) => (
            <TableCommandButton
              key={command.id}
              command={command}
              disabled={!availability[command.id]}
              active={isWpTableBorderCommandActive(command.id, borderState) || isWpTableRadiusCommandActive(command.id, borderState) || isWpTablePositionCommandActive(command.id, borderState)}
              editor={editor}
            />
          ))}
        </div>
      ))}
    </div>
  );
}

function TableCommandButton({ command, disabled, active, editor }: { command: WpTableCommand; disabled: boolean; active?: boolean; editor: Editor }) {
  return (
    <ToolButton label={command.label} disabled={disabled} active={active} onClick={() => runWpTableCommand(editor, command.id)}>
      <IconOr label={command.label}>{commandIcon(command.id)}</IconOr>
    </ToolButton>
  );
}

const BORDER_SWATCH_COLORS: Record<string, string> = {
  gray: "#64748b",
  red: "#8d1f16",
  amber: "#d97706",
  green: "#15803d",
  blue: "#2563eb",
};

function IconOr({ children, label }: { children: React.ReactNode; label: string }) {
  return children ?? <span className="text-[11px] font-medium leading-none">{label}</span>;
}

function commandIcon(id: WpTableCommand["id"]) {
  if (id === "add-row-before") return <Rows3 className="size-4" />;
  if (id === "add-row-after") return <PlusSquare className="size-4" />;
  if (id === "delete-row") return <MinusSquare className="size-4" />;
  if (id === "add-column-before") return <Columns3 className="size-4" />;
  if (id === "add-column-after") return <PlusSquare className="size-4 rotate-90" />;
  if (id === "delete-column") return <MinusSquare className="size-4 rotate-90" />;
  if (id === "toggle-header-row") return <span className="text-xs font-semibold">HR</span>;
  if (id === "toggle-header-column") return <span className="text-xs font-semibold">HC</span>;
  if (id === "toggle-header-cell") return <span className="text-xs font-semibold">TH</span>;
  if (id === "merge-cells") return <Merge className="size-4" />;
  if (id === "split-cell") return <Split className="size-4" />;
  if (id === "align-left") return <AlignLeft className="size-4" />;
  if (id === "align-center") return <AlignCenter className="size-4" />;
  if (id === "align-right") return <AlignRight className="size-4" />;
  if (id === "align-justify") return <TextAlignJustify className="size-4" />;
  if (id === "cell-gray") return <PaintBucket className="size-4 text-slate-500" />;
  if (id === "cell-yellow") return <span className="size-4 rounded bg-yellow-200" />;
  if (id === "cell-blue") return <span className="size-4 rounded bg-blue-200" />;
  if (id === "cell-clear") return <span className="text-xs">Clear</span>;
  if (id === "border-on") return <Frame className="size-4" />;
  if (id === "border-off") return <SquareDashed className="size-4" />;
  if (id === "stripes-on") return <TextAlignJustify className="size-4" />;
  if (id === "stripes-off") return <Ban className="size-4" />;
  if (id === "border-color-default") return <CircleDashed className="size-4" />;
  if (id.startsWith("border-color-")) {
    const swatch = BORDER_SWATCH_COLORS[id.slice("border-color-".length)];
    return swatch ? (
      <span className="size-4 rounded-full" style={{ backgroundColor: swatch }} />
    ) : null;
  }
  if (id === "radius-none") return <span className="size-4 rounded-none border-2 border-slate-500" />;
  if (id === "radius-sm") return <span className="size-4 rounded-[4px] border-2 border-slate-500" />;
  if (id === "radius-md") return <span className="size-4 rounded-lg border-2 border-slate-500" />;
  if (id === "radius-lg") return <span className="size-4 rounded-full border-2 border-slate-500" />;
  if (id === "pos-full") return <StretchHorizontal className="size-4" />;
  if (id === "pos-left") return <AlignHorizontalJustifyStart className="size-4" />;
  if (id === "pos-center") return <AlignHorizontalJustifyCenter className="size-4" />;
  if (id === "pos-right") return <AlignHorizontalJustifyEnd className="size-4" />;
  if (id === "fix-tables") return <Grid2X2Plus className="size-4" />;
  if (id === "delete-table") return <Trash2 className="size-4" />;
  return null;
}

function TableInsertPicker({ editor }: { editor: Editor }) {
  const [open, setOpen] = useState(false);

  const insert = (rows: number, cols: number) => {
    insertWpTable(editor, { rows, cols, withHeaderRow: true });
    setOpen(false);
  };

  return (
    <div className="relative shrink-0">
      <ToolButton label="Insert table" active={open} onClick={() => setOpen((current) => !current)}><Table2 className="size-4" /></ToolButton>
      {open ? (
        <div className="absolute left-0 top-10 z-30 w-48 rounded-xl border border-slate-200 bg-white p-2 shadow-xl shadow-slate-900/10">
          <p className="mb-2 px-1 text-xs font-semibold text-slate-500">Insert table</p>
          <div className="grid grid-cols-2 gap-1">
            {WP_TABLE_PRESETS.map((preset) => (
              <Button key={`${preset.rows}x${preset.cols}`} size="sm" type="button" variant="outline" onClick={() => insert(preset.rows, preset.cols)}>
                {preset.rows} × {preset.cols}
              </Button>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}

export function WpInlineToolbar({ editor, onImage, onFile, onEditGallery }: { editor: Editor | null; onImage: () => void; onFile: () => void; onEditGallery?: () => void }) {
  useToolbarTick(editor);
  const toolbarRef = useRef<HTMLDivElement>(null);
  const [linkPanelOpen, setLinkPanelOpen] = useState(false);
  const [linkHref, setLinkHref] = useState("");
  const [linkNewTab, setLinkNewTab] = useState(false);
  const [listPanelOpen, setListPanelOpen] = useState(false);
  const [listStartDraft, setListStartDraft] = useState("1");

  // Pin the caret guard: while the editor is open the page keeps
  // scroll-padding-top at (topbar + toolbar) so the caret never types
  // itself underneath the sticky toolbars — the old sticky-toolbar bug.
  useEffect(() => {
    const el = toolbarRef.current;
    const root = document.documentElement;
    root.classList.add("wp-editor-scroll-guard");
    const apply = () => {
      root.style.setProperty("--wp-toolbar-offset", `${64 + (el?.offsetHeight ?? 0) + 8}px`);
    };
    apply();
    const observer = new ResizeObserver(apply);
    if (el) observer.observe(el);
    return () => {
      observer.disconnect();
      root.classList.remove("wp-editor-scroll-guard");
      root.style.removeProperty("--wp-toolbar-offset");
    };
  }, []);

  if (!editor) return null;

  const blockType = getWpToolbarBlockType(editor);
  const inTable = editor.isActive("table");
  const listOutline = getWpToolbarListOutline(editor);
  const listStart = getWpToolbarListStart(editor);
  const parsedListStart = Number(listStartDraft);
  const listStartValid = Number.isInteger(parsedListStart) && parsedListStart >= 1 && parsedListStart <= 9999;
  const galleryActive = Boolean(onEditGallery && getActiveGalleryRange(editor));
  const normalizedLink = normalizeEditorLinkHref(linkHref);

  const toggleLinkPanel = () => {
    if (!linkPanelOpen) {
      const attrs = editor.getAttributes("link");
      setLinkHref(typeof attrs.href === "string" ? attrs.href : "");
      setLinkNewTab(attrs.target === "_blank");
    }
    setLinkPanelOpen((current) => !current);
  };

  const closeLinkPanel = () => setLinkPanelOpen(false);

  const applyLink = () => {
    if (!normalizedLink) return;
    editor
      .chain()
      .focus()
      .setLink({
        href: normalizedLink,
        ...(linkNewTab ? { target: "_blank", rel: "noopener" } : {}),
      })
      .run();
    closeLinkPanel();
  };

  const toggleListPanel = () => {
    if (!listPanelOpen) setListStartDraft(String(listStart ?? 1));
    setListPanelOpen((current) => !current);
  };

  const applyListStart = () => {
    if (!listStartValid) return;
    editor.chain().focus().updateAttributes("orderedList", { start: parsedListStart }).run();
    setListPanelOpen(false);
  };

  return (
    // Stacked rows: text toolbar keeps full width always; the Table tools
    // strip (when in-table) drops below and wraps to a second line instead
    // of squeezing the text toolbar.
    // Sticky under the admin topbar while scrolling; the slate backdrop
    // keeps scrolled content from showing through the gaps between rows.
    <div
      ref={toolbarRef}
      className="sticky top-16 z-30 mb-3 flex max-w-full flex-col items-center gap-2 overflow-visible rounded-b-xl bg-slate-100/95 py-1 backdrop-blur-sm"
    >
      <div data-wp-toolbar-row className="inline-flex max-w-full items-center gap-1 overflow-x-auto rounded-xl border border-slate-200 bg-white/95 p-1 shadow-md shadow-slate-900/5 backdrop-blur">
      <select
        aria-label="Block type"
        className="h-8 shrink-0 rounded-lg border border-slate-200 bg-white px-2 text-sm font-medium text-slate-700 outline-none hover:border-slate-300 focus:border-slate-900"
        value={blockType}
        onChange={(event) => setBlockType(editor, event.target.value as WpToolbarBlockType)}
      >
        <option value="paragraph">Paragraph</option>
        {WP_TOOLBAR_HEADING_LEVELS.map((level) => (
          <option key={level} value={`heading-${level}`}>Heading {level}</option>
        ))}
      </select>
      <select
        aria-label="Jenis huruf"
        className="h-8 max-w-36 shrink-0 rounded-lg border border-slate-200 bg-white px-2 text-sm font-medium text-slate-700 outline-none hover:border-slate-300 focus:border-slate-900"
        value={getWpToolbarFontFamily(editor)}
        onChange={(event) => {
          const value = event.target.value;
          if (value === "default") {
            editor.chain().focus().unsetFontFamily().run();
            return;
          }
          editor.chain().focus().setFontFamily(value).run();
        }}
      >
        {WP_FONT_FAMILIES.map((font) => (
          <option key={font.value} value={font.value}>
            {font.label}
          </option>
        ))}
      </select>
      <select
        aria-label="Ukuran huruf"
        className="h-8 w-20 shrink-0 rounded-lg border border-slate-200 bg-white px-2 text-sm font-medium text-slate-700 outline-none hover:border-slate-300 focus:border-slate-900"
        value={getWpToolbarFontSize(editor)}
        onChange={(event) => {
          const value = event.target.value;
          if (value === "default") {
            editor.chain().focus().unsetFontSize().run();
            return;
          }
          editor.chain().focus().setFontSize(value).run();
        }}
      >
        <option value="default">Ukuran</option>
        {WP_FONT_SIZES.map((size) => (
          <option key={size.value} value={size.value}>
            {size.label}
          </option>
        ))}
      </select>
      <select
        aria-label="Kapitalisasi"
        className="h-8 w-28 shrink-0 rounded-lg border border-slate-200 bg-white px-2 text-sm font-medium text-slate-700 outline-none hover:border-slate-300 focus:border-slate-900 disabled:cursor-not-allowed disabled:text-slate-400"
        disabled={editor.state.selection.empty}
        title="Ubah kapitalisasi teks terpilih"
        value=""
        onChange={(event) => {
          applyWpTextCase(editor, event.target.value as WpTextCaseMode);
        }}
      >
        <option value="">Kapital…</option>
        {WP_TEXT_CASE_MODES.map((mode) => (
          <option key={mode.value} value={mode.value}>
            {mode.label}
          </option>
        ))}
      </select>
      <span className="mx-1 h-6 w-px shrink-0 bg-slate-100" />
      <ToolButton label="Duplikat blok" onClick={() => duplicateWpBlock(editor)}><Copy className="size-4" /></ToolButton>
      <span className="mx-1 h-6 w-px shrink-0 bg-slate-100" />
      <ToolButton label="Undo" disabled={!editor.can().undo()} onClick={() => editor.chain().focus().undo().run()}><Undo2 className="size-4" /></ToolButton>
      <ToolButton label="Redo" disabled={!editor.can().redo()} onClick={() => editor.chain().focus().redo().run()}><Redo2 className="size-4" /></ToolButton>
      <span className="mx-1 h-6 w-px shrink-0 bg-slate-100" />
      <ToolButton label="Heading 2" active={blockType === "heading-2"} onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}><Heading2 className="size-4" /></ToolButton>
      <ToolButton label="Heading 3" active={blockType === "heading-3"} onClick={() => editor.chain().focus().toggleHeading({ level: 3 }).run()}><Heading3 className="size-4" /></ToolButton>
      <ToolButton label="Bold" active={editor.isActive("bold")} onClick={() => editor.chain().focus().toggleBold().run()}><Bold className="size-4" /></ToolButton>
      <ToolButton label="Italic" active={editor.isActive("italic")} onClick={() => editor.chain().focus().toggleItalic().run()}><Italic className="size-4" /></ToolButton>
      <ToolButton label="Tautan" active={linkPanelOpen || editor.isActive("link")} onClick={toggleLinkPanel}><Link2 className="size-4" /></ToolButton>
      <ToolButton label="Lepas tautan" disabled={!editor.isActive("link")} onClick={() => editor.chain().focus().unsetLink().run()}><Link2Off className="size-4" /></ToolButton>
      <ToolButton label="Bullet list" active={editor.isActive("bulletList")} onClick={() => editor.chain().focus().toggleBulletList().run()}><List className="size-4" /></ToolButton>
      <ToolButton label="Numbered list" active={editor.isActive("orderedList")} onClick={() => editor.chain().focus().toggleOrderedList().run()}><ListOrdered className="size-4" /></ToolButton>
      <ToolButton label="Indent" disabled={!listOutline.canIndent} onClick={() => editor.chain().focus().sinkListItem("listItem").run()}><IndentIncrease className="size-4" /></ToolButton>
      <ToolButton label="Outdent" disabled={!listOutline.canOutdent} onClick={() => editor.chain().focus().liftListItem("listItem").run()}><IndentDecrease className="size-4" /></ToolButton>
      <ToolButton label="Mulai nomor dari" active={listPanelOpen} disabled={listStart === null} onClick={toggleListPanel}><ListRestart className="size-4" /></ToolButton>
      <ToolButton label="Quote" active={editor.isActive("blockquote")} onClick={() => editor.chain().focus().toggleBlockquote().run()}><Quote className="size-4" /></ToolButton>
      <ToolButton label="Separator" onClick={() => editor.chain().focus().setHorizontalRule().run()}><SeparatorHorizontal className="size-4" /></ToolButton>
      <ToolButton label="Image" onClick={onImage}><ImageIcon className="size-4" /></ToolButton>
      <ToolButton label="Sisipkan file" onClick={onFile}><FileText className="size-4" /></ToolButton>
      {galleryActive && onEditGallery ? (
        <ToolButton label="Edit galeri" onClick={onEditGallery}><Images className="size-4" /></ToolButton>
      ) : null}
      </div>
      {linkPanelOpen ? (
        <div data-testid="wp-link-panel" className="w-full max-w-full rounded-xl border border-slate-200 bg-white p-3 shadow-md shadow-slate-900/5">
          <p className="mb-2 text-xs font-semibold text-slate-500">Tautan</p>
          <Input
            value={linkHref}
            placeholder="https://contoh.id atau /halaman"
            onChange={(event) => setLinkHref(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                applyLink();
              }
            }}
          />
          {linkHref.trim() !== "" && !normalizedLink ? (
            <p className="mt-1 text-xs text-red-600">
              URL tidak valid. Gunakan https://…, /halaman, atau mailto:…
            </p>
          ) : null}
          <label className="mt-2 flex items-center gap-2 text-xs text-slate-600">
            <input type="checkbox" checked={linkNewTab} onChange={(event) => setLinkNewTab(event.target.checked)} />
            Buka di tab baru
          </label>
          <div className="mt-3 flex justify-end gap-1">
            <Button size="sm" type="button" variant="outline" disabled={!editor.isActive("link")} onClick={() => {
              editor.chain().focus().unsetLink().run();
              closeLinkPanel();
            }}>
              Lepas tautan
            </Button>
            <Button size="sm" type="button" disabled={!normalizedLink} onClick={applyLink}>
              Terapkan
            </Button>
          </div>
        </div>
      ) : null}
      {listPanelOpen && listStart !== null ? (
        <div data-testid="wp-list-start-panel" className="w-full max-w-full rounded-xl border border-slate-200 bg-white p-3 shadow-md shadow-slate-900/5">
          <p className="mb-2 text-xs font-semibold text-slate-500">Penomoran</p>
          <div className="flex flex-wrap items-end gap-2">
            <label className="text-xs font-medium text-slate-600" htmlFor="wp-list-start-input">
              Mulai dari
            </label>
            <Input
              id="wp-list-start-input"
              aria-label="Mulai nomor dari"
              className="h-9 w-24"
              inputMode="numeric"
              max={9999}
              min={1}
              type="number"
              value={listStartDraft}
              onChange={(event) => setListStartDraft(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  applyListStart();
                }
              }}
            />
            <Button size="sm" type="button" disabled={!listStartValid} onClick={applyListStart}>
              Terapkan
            </Button>
            <Button
              size="sm"
              type="button"
              variant="outline"
              onClick={() => {
                editor.chain().focus().updateAttributes("orderedList", { start: 1 }).run();
                setListPanelOpen(false);
              }}
            >
              Mulai dari 1
            </Button>
          </div>
          <p className="mt-2 text-xs text-slate-500">Berlaku untuk daftar bernomor di posisi kursor.</p>
        </div>
      ) : null}
      <TableInsertPicker editor={editor} />
      {inTable ? <TableToolbar editor={editor} /> : null}
    </div>
  );
}
