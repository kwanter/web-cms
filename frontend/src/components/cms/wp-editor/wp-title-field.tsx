"use client";

import { Textarea } from "@/components/ui/textarea";

export function WpTitleField({ value, onChange, onEnter }: { value: string; onChange: (value: string) => void; onEnter?: () => void }) {
  return (
    <Textarea
      aria-label="Judul"
      className="min-h-20 resize-none border-0 bg-transparent px-0 text-4xl font-semibold leading-tight shadow-none focus-visible:ring-0"
      placeholder="Tambahkan judul"
      value={value}
      onChange={(event) => onChange(event.target.value)}
      onKeyDown={(event) => {
        if (event.key === "Enter" && !event.shiftKey) {
          event.preventDefault();
          onEnter?.();
        }
      }}
    />
  );
}
