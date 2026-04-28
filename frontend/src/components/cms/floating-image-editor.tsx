"use client";

import { Editor } from "@tiptap/react";
import {
  MoveHorizontal,
  TextCursorInput,
  Crop,
  RefreshCw,
  Trash2,
} from "lucide-react";
import { useEffect, useState, useRef } from "react";
import { createPortal } from "react-dom";

import { cn } from "@/lib/utils";


interface FloatingImageEditorProps {
  editor: Editor;
  onResize: () => void;
  onAltText: () => void;
  onCrop: () => void;
  onReplace: () => void;
  onDelete: () => void;
}

/**
 * A floating bar that appears directly below the selected image.
 * Uses a React portal to render outside the ProseMirror DOM.
 * Reacts to editor selection changes and positions itself relative to
 * the selected image's DOM position.
 */
export function FloatingImageEditor({
  editor,
  onResize,
  onAltText,
  onCrop,
  onReplace,
  onDelete,
}: FloatingImageEditorProps) {
  const [visible, setVisible] = useState(false);
  const [position, setPosition] = useState({ top: 0, left: 0, width: 0 });
  const barRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const update = () => {
      const { state } = editor;
      const { selection } = state;

      // Check if the selection is a NodeSelection on an image
      if (
        selection.constructor.name === "NodeSelection" ||
        editor.isActive("image")
      ) {
        const { from } = selection;
        // Verify it's actually an image
        const node = state.doc.nodeAt(from);
        if (!node || node.type.name !== "image") {
          setVisible(false);
          return;
        }

        // Find the image DOM node — nodeDOM returns the ProseMirror view node
        const imageDOM = editor.view.nodeDOM(from);
        if (imageDOM instanceof HTMLElement) {
          const rect = imageDOM.getBoundingClientRect();
          // position: fixed is viewport-relative — use rect values directly
          setPosition({
            top: rect.bottom + 6,
            left: rect.left,
            width: rect.width,
          });
          setVisible(true);
          return;
        }
      }

      setVisible(false);
    };

    update();
    editor.on("selectionUpdate", update);
    editor.on("transaction", update);
    return () => {
      editor.off("selectionUpdate", update);
      editor.off("transaction", update);
    };
  }, [editor]);

  if (!visible) return null;

  return createPortal(
    <div
      ref={barRef}
      className={cn(
        "fixed z-50 flex items-center gap-1",
        "bg-background border rounded-lg shadow-lg px-2 py-1.5",
        "animate-in fade-in zoom-in-95 duration-150"
      )}
      style={{
        top: position.top,
        left: position.left,
        minWidth: Math.max(position.width, 280),
      }}
    >
      <ImageActionButton
        label="Resize"
        icon={<MoveHorizontal className="w-3.5 h-3.5" />}
        onClick={onResize}
      />
      <div className="w-px h-5 bg-border mx-0.5" />
      <ImageActionButton
        label="Alt Text"
        icon={<TextCursorInput className="w-3.5 h-3.5" />}
        onClick={onAltText}
      />
      <ImageActionButton
        label="Crop"
        icon={<Crop className="w-3.5 h-3.5" />}
        onClick={onCrop}
      />
      <ImageActionButton
        label="Replace"
        icon={<RefreshCw className="w-3.5 h-3.5" />}
        onClick={onReplace}
      />
      <div className="w-px h-5 bg-border mx-0.5" />
      <ImageActionButton
        label="Delete"
        icon={<Trash2 className="w-3.5 h-3.5 text-destructive" />}
        onClick={onDelete}
        variant="destructive"
      />
    </div>,
    document.body
  );
}

function ImageActionButton({
  label,
  icon,
  onClick,
  variant = "ghost",
}: {
  label: string;
  icon: React.ReactNode;
  onClick: () => void;
  variant?: "ghost" | "destructive";
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={label}
      className={cn(
        "flex items-center gap-1.5 rounded px-2 py-1 text-xs font-medium",
        "transition-colors cursor-pointer",
        variant === "destructive"
          ? "text-destructive hover:bg-destructive/10"
          : "text-muted-foreground hover:bg-muted hover:text-foreground"
      )}
    >
      {icon}
      <span>{label}</span>
    </button>
  );
}
