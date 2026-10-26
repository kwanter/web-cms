"use client";

import Image from "next/image";
import Link from "next/link";
import { useState } from "react";

import { useFormDirty } from "@/components/cms/editor-dirty";
import { MediaLibraryBrowser } from "@/components/cms/media-library-browser";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useResourceForm } from "@/hooks/use-resource-form";
import { adminCreate, resolveAdminAssetUrl, ValidationError } from "@/lib/cms-admin-client";

import type { AdminHomepageSlide, AdminMediaFile, AdminResourceResponse } from "@/lib/cms-admin-types";

const EMPTY = {
  media_file_id: null as number | null,
  image_alt: "",
  title: "",
  description: "",
  button_label: "",
  button_url: "",
  sort_order: 0,
  is_active: false,
};

type SlideForm = typeof EMPTY;

type SlideFieldErrors = Partial<Record<keyof SlideForm, string>>;

// UX-level allow-list only. Browser filtering never proves a PNG/WebP is
// static (and MIME sniffing cannot detect animation); the server validation
// on create/update remains the authoritative C-02 gate.
const SLIDE_IMAGE_MIME = new Set(["image/jpeg", "image/png", "image/webp"]);

function validateSlide(form: SlideForm): SlideFieldErrors {
  const errors: SlideFieldErrors = {};
  if (form.media_file_id === null) {
    errors.media_file_id = "Pilih gambar slide terlebih dahulu.";
  }
  if (!form.image_alt.trim()) {
    errors.image_alt = "Teks alternatif wajib diisi.";
  } else if (form.image_alt.trim().length > 255) {
    errors.image_alt = "Teks alternatif maksimal 255 karakter.";
  }
  if (!form.title.trim()) {
    errors.title = "Judul wajib diisi.";
  } else if (form.title.trim().length > 180) {
    errors.title = "Judul maksimal 180 karakter.";
  }
  if (!form.description.trim()) {
    errors.description = "Deskripsi wajib diisi.";
  } else if (form.description.trim().length > 1000) {
    errors.description = "Deskripsi maksimal 1000 karakter.";
  }
  const label = form.button_label.trim();
  const url = form.button_url.trim();
  if (label && !url) {
    errors.button_url = "URL tombol wajib diisi ketika label tombol diisi.";
  }
  if (!label && url) {
    errors.button_label = "Label tombol wajib diisi ketika URL tombol diisi.";
  }
  if (url) {
    const httpAbsolute = /^https?:\/\/\S+$/.test(url);
    const rootRelative = url.startsWith("/") && !url.startsWith("//");
    if (!httpAbsolute && !rootRelative) {
      errors.button_url =
        "URL tombol harus berupa path relatif (diawali /) atau URL http(s)://.";
    } else if (url.length > 2048) {
      errors.button_url = "URL tombol maksimal 2048 karakter.";
    }
  }
  if (!Number.isInteger(form.sort_order) || form.sort_order < 0) {
    errors.sort_order = "Urutan harus berupa bilangan bulat minimal 0.";
  }
  return errors;
}

function rejectMediaReason(file: AdminMediaFile): string | null {
  if (!SLIDE_IMAGE_MIME.has(file.mime_type)) {
    return "Format gambar harus JPEG, PNG, atau WebP.";
  }
  if (file.deleted_at) {
    return "Berkas berada di tempat sampah dan tidak dapat dipakai.";
  }
  if (file.disk !== "public") {
    return "Berkas harus berada di penyimpanan publik.";
  }
  return null;
}

function FieldError({ id, message }: { id: string; message: string }) {
  return (
    <p id={id} className="text-sm text-[var(--brand-deep)]">
      {message}
    </p>
  );
}

export default function HomepageSlideEditor() {
  const [selectedMedia, setSelectedMedia] = useState<AdminMediaFile | null>(null);
  const [mediaError, setMediaError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<SlideFieldErrors | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  // Once the admin edits the alternative text, later media replacements must
  // never overwrite it. Prefill only happens while the field is untouched.
  const [altTouched, setAltTouched] = useState(false);

  const { form, setField, saving, error, setError, submit } = useResourceForm({
    initial: EMPTY,
    loadErrorMessage: "Gagal memuat slide.",
    successPath: "/cms/dashboard/homepage-slides",
    mapSaveError: (err) => {
      if (err instanceof ValidationError) {
        setFieldErrors(Object.fromEntries(
          Object.entries(err.fieldErrors).map(([field, messages]) => [field, messages.join(" ")]),
        ));
        return "Validasi gagal. Periksa kolom yang ditandai.";
      }
      return err instanceof Error ? err.message : "Gagal menyimpan";
    },
  });
  useFormDirty({ ...form, media: selectedMedia?.id ?? null }, true);

  function handleMediaSelect(file: AdminMediaFile) {
    const reason = rejectMediaReason(file);
    if (reason) {
      setMediaError(reason);
      return;
    }
    setMediaError(null);
    setFieldErrors((previous) => previous ? { ...previous, media_file_id: undefined } : null);
    setError(null);
    setSelectedMedia(file);
    setField("media_file_id", file.id);
    if (!altTouched) setField("image_alt", file.alt_text ?? "");
  }

  function clearCta() {
    setField("button_label", "");
    setField("button_url", "");
    setFieldErrors((previous) => previous
      ? { ...previous, button_label: undefined, button_url: undefined }
      : null);
  }

  const localErrors = fieldErrors ?? {};
  const previewSrc = resolveAdminAssetUrl(selectedMedia?.url);

  return (
    <form
      aria-labelledby="slide-form-title"
      className="max-w-2xl space-y-6"
      onSubmit={(event) => {
        event.preventDefault();
        const errors = validateSlide(form);
        setFieldErrors(Object.keys(errors).length > 0 ? errors : null);
        if (Object.keys(errors).length > 0) return;
        void submit(async () => {
          await adminCreate<AdminResourceResponse<AdminHomepageSlide>>(
            "admin/homepage-slides",
            {
              media_file_id: form.media_file_id,
              image_alt: form.image_alt.trim(),
              title: form.title.trim(),
              description: form.description.trim(),
              button_label: form.button_label.trim() || null,
              button_url: form.button_url.trim() || null,
              sort_order: form.sort_order,
              is_active: form.is_active,
            },
          );
        });
      }}
    >
      <h1 id="slide-form-title" className="text-2xl font-bold">Tambah Slide</h1>
      {error && (
        <p role="alert" className="text-[var(--brand-deep)]">
          {error}
        </p>
      )}

      <div className="space-y-2">
        {/* A picker button is not a labeled form control; an associated Label
            would override its accessible name, so render a plain heading. */}
        <Label>Gambar slide</Label>
        <div className="flex items-center gap-3">
          <Button type="button" variant="outline" className="min-h-11" onClick={() => setPickerOpen(true)}>
            {selectedMedia ? "Ganti gambar" : "Pilih gambar"}
          </Button>
          {selectedMedia && (
            <span className="min-w-0 break-all text-sm text-muted-foreground">
              {selectedMedia.original_name}
            </span>
          )}
        </div>
        {previewSrc && (
          <Image
            src={previewSrc}
            alt={form.image_alt || selectedMedia?.original_name || "Pratinjau slide"}
            width={320}
            height={140}
            unoptimized
            className="h-36 w-80 rounded-md border object-cover"
          />
        )}
        {mediaError && <FieldError id="media-selection-error" message={mediaError} />}
        {localErrors.media_file_id && (
          <FieldError id="media_file_id-error" message={localErrors.media_file_id} />
        )}
        <p className="text-sm text-muted-foreground">
          JPEG, PNG, atau WebP dari Media Library (tanpa unggah di sini). Gambar
          disarankan 1600x700 piksel. PNG/WebP wajib dipastikan gambar statis;
          pemilihan berkas hanya filter tampilan, validasi server bersifat final.
        </p>
      </div>

      <div className="space-y-2">
        <Label htmlFor="image_alt">Teks alternatif gambar</Label>
        <Input
          id="image_alt"
          className="min-h-11"
          maxLength={255}
          value={form.image_alt}
          aria-describedby={localErrors.image_alt ? "image_alt-error" : undefined}
          onChange={(e) => {
            setAltTouched(true);
            setField("image_alt", e.target.value);
          }}
        />
        {localErrors.image_alt && (
          <FieldError id="image_alt-error" message={localErrors.image_alt} />
        )}
      </div>

      <div className="space-y-2">
        <Label htmlFor="title">Judul</Label>
        <Input
          id="title"
          className="min-h-11"
          maxLength={180}
          value={form.title}
          aria-describedby={localErrors.title ? "title-error" : undefined}
          onChange={(e) => setField("title", e.target.value)}
        />
        {localErrors.title && <FieldError id="title-error" message={localErrors.title} />}
      </div>

      <div className="space-y-2">
        <Label htmlFor="description">Deskripsi</Label>
        <Textarea
          id="description"
          rows={4}
          maxLength={1000}
          value={form.description}
          aria-describedby={localErrors.description ? "description-error" : undefined}
          onChange={(e) => setField("description", e.target.value)}
        />
        {localErrors.description && (
          <FieldError id="description-error" message={localErrors.description} />
        )}
      </div>

      <fieldset className="space-y-2">
        <legend className="text-sm font-medium">Tombol tautan (opsional)</legend>
        <div className="space-y-2">
          <Label htmlFor="button_label">Label tombol</Label>
          <Input
            id="button_label"
            className="min-h-11"
            maxLength={80}
            value={form.button_label}
            aria-describedby={
              localErrors.button_label ? "button_label-error" : undefined
            }
            onChange={(e) => setField("button_label", e.target.value)}
          />
          {localErrors.button_label && (
            <FieldError id="button_label-error" message={localErrors.button_label} />
          )}
        </div>
        <div className="space-y-2">
          <Label htmlFor="button_url">URL tombol</Label>
          <Input
            id="button_url"
            className="min-h-11"
            type="text"
            inputMode="url"
            spellCheck={false}
            maxLength={2048}
            value={form.button_url}
            aria-describedby={
              localErrors.button_url ? "button_url-error" : undefined
            }
            onChange={(e) => setField("button_url", e.target.value)}
          />
          {localErrors.button_url && (
            <FieldError id="button_url-error" message={localErrors.button_url} />
          )}
          <p className="text-sm text-muted-foreground">
            Path relatif situs (contoh: /layanan) atau URL lengkap http(s)://.
          </p>
        </div>
        <Button type="button" variant="ghost" size="sm" className="min-h-11" onClick={clearCta}>
          Bersihkan tombol
        </Button>
      </fieldset>

      <div className="space-y-2">
        <Label htmlFor="sort_order">Urutan</Label>
        <Input
          id="sort_order"
          className="min-h-11"
          type="number"
          min={0}
          step={1}
          value={form.sort_order}
          aria-describedby={localErrors.sort_order ? "sort_order-error" : undefined}
          onChange={(e) =>
            setField("sort_order", e.target.value === "" ? 0 : Number(e.target.value))
          }
        />
        {localErrors.sort_order && (
          <FieldError id="sort_order-error" message={localErrors.sort_order} />
        )}
      </div>

      <div className="flex min-h-11 items-center gap-3">
        <input
          id="is_active"
          type="checkbox"
          checked={form.is_active}
          onChange={(e) => setField("is_active", e.target.checked)}
        />
        <Label htmlFor="is_active" className="min-h-11">Aktifkan slide</Label>
      </div>

      <div className="flex gap-3">
        <Button type="submit" className="min-h-11" disabled={saving}>
          {saving ? "Menyimpan..." : "Simpan"}
        </Button>
        <Button type="button" variant="outline" className="min-h-11" asChild>
          <Link href="/cms/dashboard/homepage-slides">Batal</Link>
        </Button>
      </div>

      <MediaLibraryBrowser
        open={pickerOpen}
        onOpenChange={setPickerOpen}
        onSelect={handleMediaSelect}
        filterType="image"
        title="Pilih Gambar Slide"
      />
    </form>
  );
}
