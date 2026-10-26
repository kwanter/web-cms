"use client";

import { ImagePlus, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { MediaLibraryBrowser } from "@/components/cms/media-library-browser";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useObjectUrlPool } from "@/hooks/use-object-url-pool";
import { adminUploadImage, resolveAdminAssetUrl } from "@/lib/cms-admin-client";

import type { GalleryEditInitial } from "./wp-gallery-node";
import type { AdminMediaFile } from "@/lib/cms-admin-types";

export type WpGalleryImage = {
  src: string;
  alt?: string;
};

export type WpGalleryDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Insert mode (default): the built gallery HTML is appended to the document. */
  onInsert: (html: string) => void;
  /**
   * Edit mode: present when the dialog is opened for an existing gallery.
   * Receives the surviving image list and columns so the canvas can rebuild
   * the node while preserving per-image captions. Identity-stable per edit
   * session; the session key tracks content (image srcs + columns), so
   * identity-only recreation does not reset dialog state.
   */
  onSave?: (update: { images: WpGalleryImage[]; columns: string }) => void;
  initial?: GalleryEditInitial | null;
};

type GalleryEntry = {
  id: number;
  alt: string;
  /** Server URL, or null while a picked file is still uploading. */
  src: string | null;
  /** Local display URL for the picked file; cleared once `src` arrives. */
  localUrl: string | null;
  /** Present only for files picked from disk — library picks are already uploaded. */
  file?: File;
};

function fileToGalleryImage(file: AdminMediaFile): WpGalleryImage {
  return {
    src: resolveAdminAssetUrl(file.url) ?? resolveAdminAssetUrl(file.path) ?? file.url,
    alt: file.alt_text || file.original_name,
  };
}

function escapeHtmlAttribute(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("\"", "&quot;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

export function buildGalleryHtml(images: WpGalleryImage[], columns: string): string {
  const safeColumns = ["2", "3", "4"].includes(columns) ? columns : "3";
  const items = images
    .map((image) => `<img src="${escapeHtmlAttribute(image.src)}" alt="${escapeHtmlAttribute(image.alt ?? "")}" />`)
    .join("");
  return `<figure class="wp-block-gallery columns-${safeColumns}">${items}</figure><p></p>`;
}

export function WpGalleryInsertDialog(props: WpGalleryDialogProps) {
  // The Dialog stays mounted while closing so Radix can play its exit
  // animation; the session remounts on the next open (episode bump) or when
  // the edit-session content actually changes, not on object identity alone.
  const [episodeState, setEpisodeState] = useState({ open: props.open, episode: 0 });
  let current = episodeState;
  if (episodeState.open !== props.open) {
    current = { open: props.open, episode: props.open ? episodeState.episode + 1 : episodeState.episode };
    setEpisodeState(current);
  }
  const contentKey = JSON.stringify([
    props.initial?.images.map((image) => image.src),
    props.initial?.columns,
  ]);
  return (
    <Dialog open={props.open} onOpenChange={props.onOpenChange}>
      <GalleryDialogSession key={`${current.episode}-${contentKey}`} {...props} />
    </Dialog>
  );
}

function GalleryDialogSession({ open, onOpenChange, onInsert, onSave, initial }: WpGalleryDialogProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [images, setImages] = useState<GalleryEntry[]>(() => initial?.images.map((image, index) => ({
    id: index + 1, alt: image.alt ?? "", src: image.src, localUrl: null,
  })) ?? []);
  const [columns, setColumns] = useState(initial?.columns ?? "3");
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const uploadRequestId = useRef(0);
  const entryId = useRef(initial?.images.length ?? 0);
  const { create: createObjectUrl, revoke: revokeObjectUrl } = useObjectUrlPool();

  const nextEntryId = () => {
    entryId.current += 1;
    return entryId.current;
  };

  const addImage = (image: WpGalleryImage) =>
    setImages((current) => [
      ...current,
      { id: nextEntryId(), alt: image.alt ?? "", src: image.src, localUrl: null },
    ]);

  const removeImage = (entry: GalleryEntry) => {
    // Revoke outside the state updater so the updater stays pure.
    revokeObjectUrl(entry.localUrl);
    setImages((current) => current.filter((image) => image.id !== entry.id));
  };

  /** Close, dropping any picks that never made it to the server. */
  const closeAndReset = () => {
    uploadRequestId.current += 1;
    images.forEach((entry) => revokeObjectUrl(entry.localUrl));
    setImages([]);
    setColumns("3");
    setError(null);
    setUploading(false);
    onOpenChange(false);
  };

  // Parent-driven close (or Escape): drop pending uploads and release local
  // previews even though the session stays mounted during the exit animation.
  // State itself resets through the episode remount on the next open.
  useEffect(() => {
    if (open) return;
    uploadRequestId.current += 1;
    images.forEach((entry) => revokeObjectUrl(entry.localUrl));
  }, [open, images, revokeObjectUrl]);

  const handleUploads = async (files?: FileList | null) => {
    if (!files?.length) return;
    const requestId = uploadRequestId.current + 1;
    uploadRequestId.current = requestId;
    setUploading(true);
    setError(null);

    // Preview the picked bytes immediately; the server URL replaces them below.
    const picked: GalleryEntry[] = Array.from(files).map((file) => ({
      id: nextEntryId(),
      alt: file.name,
      src: null,
      localUrl: createObjectUrl(file),
      file,
    }));
    setImages((current) => [...current, ...picked]);

    try {
      const uploaded = await Promise.all(picked.map(async (entry) => {
        const response = await adminUploadImage(entry.file as File);
        const src = resolveAdminAssetUrl(response.data.url) ?? response.data.url;
        return { id: entry.id, src };
      }));
      // A cancelled dialog owns nothing now: drop the result silently.
      if (uploadRequestId.current !== requestId) return;
      uploaded.forEach((item) => {
        revokeObjectUrl(picked.find((entry) => entry.id === item.id)?.localUrl);
      });
      setImages((current) => current.map((entry) => {
        const match = uploaded.find((item) => item.id === entry.id);
        return match ? { ...entry, src: match.src, localUrl: null } : entry;
      }));
    } catch (caught) {
      if (uploadRequestId.current !== requestId) return;
      setError(caught instanceof Error ? caught.message : "Gagal upload gambar.");
    } finally {
      if (uploadRequestId.current === requestId) setUploading(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  };

  const readyImages = images.flatMap((entry) =>
    entry.src ? [{ src: entry.src, alt: entry.alt }] : [],
  );
  const allUploaded = images.length > 0 && readyImages.length === images.length;

  const isEdit = Boolean(initial);

  // (Re)seed the dialog state whenever it opens. Edit mode starts from the
  // existing gallery; insert mode always starts empty. `initial` is a stable
  // object the canvas creates for one edit session.
  // The keyed session owns its state and object URLs; closing unmounts it.
  useEffect(() => {
    return () => { uploadRequestId.current += 1; };
  }, []);

  const insert = () => {
    if (!allUploaded) return;
    onInsert(buildGalleryHtml(readyImages, columns));
    closeAndReset();
  };

  const save = () => {
    if (!allUploaded || !onSave) return;
    onSave({ images: readyImages, columns });
    closeAndReset();
  };

  return (
    <>
      <>
        <DialogContent className="sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle>{isEdit ? "Edit gallery" : "Insert gallery"}</DialogTitle>
          </DialogHeader>
          <div className="grid gap-4 sm:grid-cols-[1fr_180px]">
            <div className="space-y-3">
              <div className="flex flex-wrap gap-2">
                <Button type="button" variant="outline" onClick={() => setLibraryOpen(true)}>
                  <ImagePlus className="mr-2 size-4" />Tambah dari library
                </Button>
                <Input ref={inputRef} multiple accept="image/*" className="max-w-xs" type="file" onChange={(event) => void handleUploads(event.target.files)} />
              </div>
              <div className="grid min-h-48 grid-cols-3 gap-2 rounded-lg border bg-slate-50 p-3">
                {images.length ? images.map((image) => (
                  <div key={image.id} className="group relative overflow-hidden rounded-md border bg-white">
                    <img src={image.src ?? image.localUrl ?? ""} alt={image.alt} className="aspect-square w-full object-cover" />
                    <button aria-label={`Hapus gambar ${image.alt || image.id}`} className="absolute right-1 top-1 rounded bg-white/90 p-1 opacity-0 shadow group-hover:opacity-100" type="button" onClick={() => removeImage(image)}>
                      <X className="size-3" />
                    </button>
                  </div>
                )) : <p className="col-span-3 self-center text-center text-sm text-slate-500">Belum ada gambar.</p>}
              </div>
            </div>
            <div className="space-y-2">
              <Label>Columns</Label>
              <Select value={columns} onValueChange={setColumns}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="2">2 columns</SelectItem>
                  <SelectItem value="3">3 columns</SelectItem>
                  <SelectItem value="4">4 columns</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          {error ? <p className="text-sm text-red-600">{error}</p> : null}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={closeAndReset}>Cancel</Button>
            {isEdit ? (
              <Button disabled={uploading || !allUploaded} type="button" onClick={save}>Simpan perubahan</Button>
            ) : (
              <Button disabled={uploading || !allUploaded} type="button" onClick={insert}>Insert gallery</Button>
            )}
          </DialogFooter>
        </DialogContent>
      </>
      <MediaLibraryBrowser
        filterType="image"
        open={libraryOpen}
        title="Tambah gambar gallery"
        onOpenChange={setLibraryOpen}
        onSelect={(file) => addImage(fileToGalleryImage(file))}
      />
    </>
  );
}
