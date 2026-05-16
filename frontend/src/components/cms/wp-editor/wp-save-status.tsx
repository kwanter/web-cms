"use client";

import { AlertCircle, CheckCircle2, Loader2 } from "lucide-react";

import type { WpSaveState } from "@/components/cms/wp-editor/wp-editor-types";

export function WpSaveStatus({ state }: { state: WpSaveState }) {
  const map = {
    idle: "Ready",
    loading: "Loading…",
    dirty: "Unsaved changes",
    saving: "Saving…",
    saved: "Saved",
    error: "Error",
  } as const;
  if (state === "saving" || state === "loading") return <span className="flex items-center gap-1 text-sm text-slate-500"><Loader2 className="size-4 animate-spin" />{map[state]}</span>;
  if (state === "saved") return <span className="flex items-center gap-1 text-sm text-emerald-600"><CheckCircle2 className="size-4" />{map[state]}</span>;
  if (state === "error") return <span className="flex items-center gap-1 text-sm text-red-600"><AlertCircle className="size-4" />{map[state]}</span>;
  return <span className="text-sm text-slate-500">{map[state]}</span>;
}
