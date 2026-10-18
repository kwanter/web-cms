"use client";

import { Heading2, ImageIcon, Layers, List, Minus, Pilcrow, Quote, Table2, Video, Images } from "lucide-react";

import { insertWpTable } from "@/components/cms/wp-editor/wp-table-tools";
import { canonicalYoutubeEmbedSrc } from "@/components/cms/wp-editor/youtube-embed";
import { Button } from "@/components/ui/button";

import type { Editor } from "@tiptap/react";

type Block = {
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  run: (editor: Editor) => void;
};

export function WpSlashInserter({ editor, onImage, onGallery }: { editor: Editor | null; onImage: () => void; onGallery: () => void }) {
  if (!editor) return null;

  const blocks: Block[] = [
    { label: "Paragraph", icon: Pilcrow, run: (target) => target.chain().focus().setParagraph().run() },
    { label: "Heading", icon: Heading2, run: (target) => target.chain().focus().toggleHeading({ level: 2 }).run() },
    { label: "List", icon: List, run: (target) => target.chain().focus().toggleBulletList().run() },
    { label: "Quote", icon: Quote, run: (target) => target.chain().focus().toggleBlockquote().run() },
    { label: "Table", icon: Table2, run: (target) => insertWpTable(target, { rows: 3, cols: 3, withHeaderRow: true }) },
    { label: "Tabs", icon: Layers, run: (target) => target.chain().focus().insertTabsBlock().run() },
    { label: "Image", icon: ImageIcon, run: () => onImage() },
    { label: "Gallery", icon: Images, run: () => onGallery() },
    { label: "YouTube", icon: Video, run: (target) => {
      const input = window.prompt("URL YouTube");
      if (!input) return;

      const src = canonicalYoutubeEmbedSrc(input);
      if (!src) {
        window.alert("URL YouTube tidak valid.");
        return;
      }

      target.commands.setYoutubeVideo({ src });
    } },
    { label: "Separator", icon: Minus, run: (target) => target.chain().focus().setHorizontalRule().run() },
  ];

  return (
    <div id="wp-quick-inserter" className="mt-6 rounded-2xl border border-dashed border-slate-200 bg-slate-50/70 p-3">
      <p className="mb-3 text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">Add block</p>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
        {blocks.map((block) => {
          const Icon = block.icon;
          return (
            <Button key={block.label} className="min-w-0 justify-start border-slate-200 bg-white text-slate-700 shadow-none hover:bg-slate-100" size="sm" type="button" variant="outline" onClick={() => block.run(editor)}>
              <Icon className="mr-2 size-4 shrink-0" /><span className="truncate">{block.label}</span>
            </Button>
          );
        })}
      </div>
    </div>
  );
}
