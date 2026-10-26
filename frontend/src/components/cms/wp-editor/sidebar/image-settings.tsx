"use client";

import { ArrowDown, ArrowUp, ImageIcon, Link2, RotateCcw, Trash2, UploadCloud } from "lucide-react";
import { useMemo, useState } from "react";

import { IMAGE_ALIGNMENTS, IMAGE_ASPECT_RATIOS, IMAGE_OBJECT_POSITIONS, IMAGE_RADIUS_PRESETS, IMAGE_SIZE_PRESETS, resetImageAttrs } from "@/components/cms/wp-editor/image-attrs";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

import type { WpBlockCanvasHandle } from "@/components/cms/wp-editor/wp-block-canvas";
import type { WpImageAttrs, WpSelectedBlock } from "@/components/cms/wp-editor/wp-editor-state";
import type { RefObject } from "react";

type ImageForm = {
  alt: string;
  title: string;
  width: string;
  height: string;
  className: string;
  caption: string;
  href: string;
  openNewTab: boolean;
  aspectRatio: string;
  objectFit: "contain" | "cover" | "fill";
  objectPosition: string;
  borderRadius: string;
};

function attr(value: unknown): string {
  return typeof value === "string" || typeof value === "number" ? String(value) : "";
}

function formFromBlock(block: WpSelectedBlock): ImageForm {
  const attrs = block.attrs ?? {};

  return {
    alt: attr(attrs.alt),
    title: attr(attrs.title),
    width: attr(attrs.width),
    height: attr(attrs.height),
    className: attr(attrs.class) || "alignnone",
    caption: attr(attrs.caption),
    href: attr(attrs.href),
    openNewTab: attrs.target === "_blank",
    aspectRatio: attr(attrs.aspectRatio),
    objectFit: attrs.objectFit === "cover" || attrs.objectFit === "fill" ? attrs.objectFit : "contain",
    objectPosition: attr(attrs.objectPosition) || "center",
    borderRadius: attr(attrs.borderRadius),
  };
}

function Section({ title, helper, children }: { title: string; helper?: string; children: React.ReactNode }) {
  return (
    <section className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="mb-3">
        <h3 className="truncate text-sm font-semibold text-slate-900">{title}</h3>
        {helper ? <p className="mt-1 text-xs leading-5 text-slate-500">{helper}</p> : null}
      </div>
      <div className="space-y-3">{children}</div>
    </section>
  );
}

function PresetButton({ active, children, onClick }: { active: boolean; children: React.ReactNode; onClick: () => void }) {
  return (
    <Button className={`min-w-0 ${active ? "border-blue-200 bg-blue-50 text-blue-700 hover:bg-blue-100" : ""}`} size="sm" type="button" variant="outline" onClick={onClick}>
      <span className="truncate">{children}</span>
    </Button>
  );
}

export function ImageSettings({ block, canvasRef, onReplaceImage }: { block: WpSelectedBlock; canvasRef: RefObject<WpBlockCanvasHandle | null>; onReplaceImage: () => void }) {
  const [form, setForm] = useState<ImageForm>(() => formFromBlock(block));
  const source = useMemo(
    () => JSON.stringify([block.id, block.attrs?.src, formFromBlock(block)]),
    [block],
  );
  const [previousSource, setPreviousSource] = useState(source);
  if (previousSource !== source) {
    setPreviousSource(source);
    setForm(formFromBlock(block));
  }
  const src = typeof block.attrs?.src === "string" ? block.attrs.src : "";
  const selectedSize = useMemo(() => {
    if (!form.width && !form.height) return "full";
    return Object.entries(IMAGE_SIZE_PRESETS).find(([, preset]) => preset.width === form.width)?.[0] ?? "custom";
  }, [form.height, form.width]);

  const update = (patch: Partial<ImageForm>, attrs?: WpImageAttrs) => {
    const next = { ...form, ...patch };
    setForm(next);
    canvasRef.current?.updateImage({
      alt: next.alt,
      title: next.title,
      width: next.width || undefined,
      height: next.height || undefined,
      class: next.className,
      caption: next.caption || undefined,
      href: next.href || undefined,
      target: next.openNewTab ? "_blank" : undefined,
      rel: next.openNewTab ? "noopener noreferrer" : undefined,
      aspectRatio: next.aspectRatio || undefined,
      objectFit: next.objectFit,
      objectPosition: next.objectPosition,
      borderRadius: next.borderRadius || undefined,
      ...attrs,
    });
  };

  const applySizePreset = (presetName: keyof typeof IMAGE_SIZE_PRESETS) => {
    const preset = IMAGE_SIZE_PRESETS[presetName];
    update({ width: preset.width, height: "" }, { width: preset.width || undefined, height: undefined });
  };

  const reset = () => {
    const next = { ...form, width: "", height: "", className: "alignnone", caption: "", href: "", openNewTab: false, aspectRatio: "", objectFit: "contain" as const, objectPosition: "center", borderRadius: "" };
    setForm(next);
    canvasRef.current?.updateImage(resetImageAttrs());
  };

  return (
    <div className="min-w-0 space-y-4 overflow-hidden">
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-gradient-to-br from-slate-50 to-white shadow-sm">
        <div className="flex min-w-0 items-center justify-between gap-3 border-b border-slate-200 px-4 py-3">
          <div className="min-w-0">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Image block</p>
            <p className="truncate text-sm font-medium text-slate-900">{form.alt || "Untitled image"}</p>
          </div>
          <ImageIcon className="size-5 text-blue-500" />
        </div>
        <div className="bg-[linear-gradient(45deg,#e2e8f0_25%,transparent_25%),linear-gradient(-45deg,#e2e8f0_25%,transparent_25%),linear-gradient(45deg,transparent_75%,#e2e8f0_75%),linear-gradient(-45deg,transparent_75%,#e2e8f0_75%)] bg-[length:20px_20px] bg-[position:0_0,0_10px,10px_-10px,-10px_0px] p-4">
          {src ? <img alt={form.alt} className="mx-auto max-h-56 max-w-full object-contain shadow-sm" src={src} style={{ aspectRatio: form.aspectRatio || undefined, borderRadius: form.borderRadius || undefined, objectFit: form.objectFit, objectPosition: form.objectPosition }} /> : null}
        </div>
        <div className="grid min-w-0 grid-cols-2 gap-2 p-3">
          <Button className="min-w-0" type="button" variant="outline" onClick={onReplaceImage}><UploadCloud className="mr-2 size-4 shrink-0" /><span className="truncate">Replace</span></Button>
          <Button className="min-w-0" type="button" variant="destructive" onClick={() => canvasRef.current?.deleteSelectionOrBlock(block.pos)}><Trash2 className="mr-2 size-4 shrink-0" /><span className="truncate">Remove</span></Button>
        </div>
        <div className="grid min-w-0 grid-cols-2 gap-2 px-3 pb-3">
          <Button className="min-w-0" type="button" variant="outline" aria-label="Move up" onClick={() => canvasRef.current?.moveBlock("up", block.pos)}><ArrowUp className="mr-2 size-4 shrink-0" /><span className="truncate">Move up</span></Button>
          <Button className="min-w-0" type="button" variant="outline" aria-label="Move down" onClick={() => canvasRef.current?.moveBlock("down", block.pos)}><ArrowDown className="mr-2 size-4 shrink-0" /><span className="truncate">Move down</span></Button>
        </div>
      </section>

      <Section helper="Use descriptive alt text. Caption is stored with image attrs for this editor toolset." title="Text metadata">
        <div className="space-y-2">
          <Label>Alt text</Label>
          <Input value={form.alt} onChange={(event) => update({ alt: event.target.value })} />
        </div>
        <div className="space-y-2">
          <Label>Title</Label>
          <Input value={form.title} onChange={(event) => update({ title: event.target.value })} />
        </div>
        <div className="space-y-2">
          <Label>Caption</Label>
          <Textarea rows={3} value={form.caption} onChange={(event) => update({ caption: event.target.value })} />
        </div>
      </Section>

      <Section helper="Control image flow and dimensions. Full clears fixed dimensions." title="Layout">
        <div className="space-y-2">
          <Label>Alignment</Label>
          <div className="grid grid-cols-2 gap-2 2xl:grid-cols-3">
            {IMAGE_ALIGNMENTS.map((option) => <PresetButton key={option} active={form.className === option} onClick={() => update({ className: option })}>{option.replace("align", "") || "none"}</PresetButton>)}
          </div>
        </div>
        <div className="space-y-2">
          <Label>Size preset</Label>
          <div className="grid grid-cols-2 gap-2">
            {Object.entries(IMAGE_SIZE_PRESETS).map(([key, preset]) => <PresetButton key={key} active={selectedSize === key} onClick={() => applySizePreset(key as keyof typeof IMAGE_SIZE_PRESETS)}>{preset.label}</PresetButton>)}
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-2"><Label>Width</Label><Input inputMode="numeric" value={form.width} onChange={(event) => update({ width: event.target.value })} /></div>
          <div className="space-y-2"><Label>Height</Label><Input inputMode="numeric" value={form.height} onChange={(event) => update({ height: event.target.value })} /></div>
        </div>
      </Section>

      <Section helper="Crop-like controls use safe object-fit/position metadata and generated styles." title="Style & crop">
        <div className="space-y-2">
          <Label>Aspect ratio</Label>
          <div className="grid grid-cols-2 gap-2 2xl:grid-cols-3">
            {IMAGE_ASPECT_RATIOS.map((option) => <PresetButton key={option.label} active={form.aspectRatio === option.value} onClick={() => update({ aspectRatio: option.value })}>{option.label}</PresetButton>)}
          </div>
        </div>
        <div className="grid grid-cols-2 gap-2 2xl:grid-cols-3">
          {(["contain", "cover", "fill"] as const).map((fit) => <PresetButton key={fit} active={form.objectFit === fit} onClick={() => update({ objectFit: fit })}>{fit}</PresetButton>)}
        </div>
        <div className="space-y-2">
          <Label>Position</Label>
          <div className="grid grid-cols-2 gap-2 2xl:grid-cols-3">
            {IMAGE_OBJECT_POSITIONS.map((position) => <PresetButton key={position} active={form.objectPosition === position} onClick={() => update({ objectPosition: position })}>{position}</PresetButton>)}
          </div>
        </div>
        <div className="space-y-2">
          <Label>Radius</Label>
          <div className="grid grid-cols-2 gap-2">
            {IMAGE_RADIUS_PRESETS.map((radius) => <PresetButton key={radius.value} active={form.borderRadius === radius.value} onClick={() => update({ borderRadius: radius.value })}>{radius.label}</PresetButton>)}
          </div>
        </div>
      </Section>

      <Section helper="Opening a new tab automatically adds noopener noreferrer metadata." title="Link">
        <div className="space-y-2">
          <Label>URL</Label>
          <div className="relative"><Link2 className="pointer-events-none absolute left-3 top-2.5 size-4 text-slate-400" /><Input className="pl-9" placeholder="https://..." value={form.href} onChange={(event) => update({ href: event.target.value })} /></div>
        </div>
        <label className="flex items-center gap-2 text-sm text-slate-700">
          <Checkbox checked={form.openNewTab} onCheckedChange={(value) => update({ openNewTab: Boolean(value) })} />
          Open link in new tab
        </label>
      </Section>

      <Button className="w-full" type="button" variant="outline" onClick={reset}><RotateCcw className="mr-2 size-4" />Reset image formatting</Button>
    </div>
  );
}
