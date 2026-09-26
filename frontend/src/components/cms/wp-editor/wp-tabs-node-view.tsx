"use client";

import { NodeViewContent, NodeViewWrapper } from "@tiptap/react";

import type { NodeViewProps } from "@tiptap/react";

/**
 * Interactive authoring surface for one `wpTabPanel` (spec
 * spec-feature-editor-tabs-block REQ-002): a title input plus
 * add/remove/move controls around the rich `NodeViewContent` area. The
 * wrapper (`wpTabs`) renders natively — only the panel needs a view.
 *
 * Group position is derived from the panel position (`before(1)`); index and
 * count come from the wrapper so controls can disable themselves at the
 * boundaries (min 1 / max 8 panels are guarded by the commands too).
 */
export function WpTabPanelView(props: NodeViewProps) {
  const { editor, getPos, node, updateAttributes } = props;

  let groupPos: number | null = null;
  let panelIndex = 0;
  let panelCount = 1;
  try {
    const posValue = getPos();
    if (typeof posValue === "number") {
      const $pos = editor.state.doc.resolve(posValue);
      groupPos = $pos.before(1);
      panelIndex = $pos.index(1);
      panelCount = $pos.node(1).childCount;
    }
  } catch {
    // Position not resolvable during the very first render — controls stay
    // disabled for that tick; contenteditable content is unaffected.
  }

  const title = typeof node.attrs.title === "string" ? node.attrs.title : "";

  const disabled = groupPos === null;
  const removeDisabled = disabled || panelCount <= 1;
  const addDisabled = disabled || panelCount >= 8;

  return (
    <NodeViewWrapper className="wp-tabs__panel-host" as="div">
      <div
        className="wp-tabs__panel-tools"
        contentEditable={false}
        draggable={false}
      >
        <input
          aria-label={`Judul tab ${panelIndex + 1}`}
          className="wp-tabs__title-input"
          value={title}
          placeholder={`Tab ${panelIndex + 1}`}
          disabled={disabled}
          onChange={(event) => updateAttributes({ title: event.target.value })}
        />
        <button
          type="button"
          aria-label="Tambah tab"
          className="wp-tabs__tool"
          disabled={addDisabled}
          onClick={() => {
            if (groupPos !== null) editor.commands.addTabPanel(groupPos);
          }}
        >
          +
        </button>
        <button
          type="button"
          aria-label="Hapus tab"
          className="wp-tabs__tool"
          disabled={removeDisabled}
          onClick={() => {
            if (groupPos !== null) editor.commands.removeTabPanel(groupPos, panelIndex);
          }}
        >
          ×
        </button>
        <button
          type="button"
          aria-label="Pindah tab ke atas"
          className="wp-tabs__tool"
          disabled={disabled || panelIndex === 0}
          onClick={() => {
            if (groupPos !== null) editor.commands.moveTabPanel(groupPos, panelIndex, -1);
          }}
        >
          ↑
        </button>
        <button
          type="button"
          aria-label="Pindah tab ke bawah"
          className="wp-tabs__tool"
          disabled={disabled || panelIndex === panelCount - 1}
          onClick={() => {
            if (groupPos !== null) editor.commands.moveTabPanel(groupPos, panelIndex, 1);
          }}
        >
          ↓
        </button>
      </div>
      <NodeViewContent className="wp-tabs__panel-content" />
    </NodeViewWrapper>
  );
}
