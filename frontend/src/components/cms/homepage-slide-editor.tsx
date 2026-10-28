"use client";

import Image from "next/image";
import Link from "next/link";
import { useRef, useState } from "react";

import { useFormDirty } from "@/components/cms/editor-dirty";
import { MediaLibraryBrowser } from "@/components/cms/media-library-browser";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useResourceForm } from "@/hooks/use-resource-form";
import { adminCreate, adminShow, adminUpdate, adminUploadImage, resolveAdminAssetUrl, ValidationError } from "@/lib/cms-admin-client";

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

function validateSlide(form: SlideForm, requireMedia: boolean): SlideFieldErrors {
  const errors: SlideFieldErrors = {};
  // Create always needs an image; an existing image-less record stays
  // repairable and the server (not the browser) gates activation on media.
  if (requireMedia && form.media_file_id === null) {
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
  } else if (form.sort_order > 2147483647) {
    errors.sort_order = "Urutan maksimal 2147483647.";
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

export default function HomepageSlideEditor({ slideId }: { slideId?: number }) {
  const [selectedMedia, setSelectedMedia] = useState<AdminMediaFile | null>(null);
  const [mediaError, setMediaError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<SlideFieldErrors | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  // Direct upload runs the server upload endpoint first; the resulting media
  // row then flows through the same selection rules as a library pick.
  const [uploading, setUploading] = useState(false);
  const uploadInput = useRef<HTMLInputElement>(null);
  // Packet 4B: a persisted preview whose bytes fail to load hides the frame
  // and surfaces the honest missing-image notice; any later preview (load or
  // replacement) clears the failed state again.
  const [previewFailed, setPreviewFailed] = useState(false);
  // The loaded record, kept separate from any newly picked media file so the
  // persisted image preview never fabricates an AdminMediaFile object.
  const [loadedSlide, setLoadedSlide] = useState<AdminHomepageSlide | null>(null);
  // Tracks the load outcome: the dirty guard enables only on success, and a
  // failed load must never leave an unsafe save button reachable.
  const [loadState, setLoadState] = useState<"loading" | "ready" | "failed">(
    slideId ? "loading" : "ready",
  );
  // Once the admin edits the alternative text, later media replacements must
  // never overwrite it. Prefill only happens while the field is untouched.
  const [altTouched, setAltTouched] = useState(false);

  const { form, setField, loading, saving, error, setError, submit } = useResourceForm({
    initial: EMPTY,
    loadKey: slideId,
    load: slideId
      ? async () => {
          try {
            const { data } = await adminShow<
              AdminResourceResponse<AdminHomepageSlide>
            >("admin/homepage-slides", slideId);
            setLoadedSlide(data);
            setLoadState("ready");
            setPreviewFailed(false);
            return {
              media_file_id: data.media_file_id,
              image_alt: data.image_alt,
              title: data.title,
              description: data.description,
              button_label: data.button_label ?? "",
              button_url: data.button_url ?? "",
              sort_order: data.sort_order,
              is_active: data.is_active,
            };
          } catch (err) {
            setLoadState("failed");
            throw err;
          }
        }
      : undefined,
    loadErrorMessage: "Gagal memuat slide. Kembali ke daftar dan coba lagi.",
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
  // The dirty baseline is captured on the first render after the load
  // succeeded, so a freshly loaded record is never reported as edited.
  useFormDirty({ ...form, media: selectedMedia?.id ?? null }, loadState === "ready");

  function handleMediaSelect(file: AdminMediaFile) {
    const reason = rejectMediaReason(file);
    if (reason) {
      setMediaError(reason);
      return;
    }
    setMediaError(null);
    setFieldErrors((previous) => previous ? { ...previous, media_file_id: undefined } : null);
    setError(null);
    setPreviewFailed(false);
    setSelectedMedia(file);
    setField("media_file_id", file.id);
    // Create mode prefills from the media file; edit mode keeps the loaded
    // author alt even when the field was never touched.
    if (!slideId && !altTouched) setField("image_alt", file.alt_text ?? "");
  }

  // UX-level MIME gate only; the server stays the final validator for both the
  // upload endpoint and the slide save.
  async function handleUploadSlide(file: File | undefined) {
    if (!file || uploading) return;
    if (!SLIDE_IMAGE_MIME.has(file.type)) {
      setMediaError("Format gambar harus JPEG, PNG, atau WebP.");
      return;
    }
    setUploading(true);
    setMediaError(null);
    try {
      const { data } = await adminUploadImage(file);
      handleMediaSelect(data);
    } catch {
      setMediaError("Gagal mengunggah gambar. Pastikan berkas gambar valid.");
    } finally {
      setUploading(false);
    }
  }

  function clearCta() {
    setField("button_label", "");
    setField("button_url", "");
    setFieldErrors((previous) => previous
      ? { ...previous, button_label: undefined, button_url: undefined }
      : null);
  }

  const localErrors = fieldErrors ?? {};
  // A newly picked file wins; otherwise show the persisted slide image. A
  // failed preview renders nothing instead of a broken frame.
  const previewSrc = previewFailed
    ? null
    : resolveAdminAssetUrl(selectedMedia?.url ?? loadedSlide?.image_url);

  if (loading) {
    return <p role="status" className="text-muted-foreground">Memuat slide...</p>;
  }

  if (loadState === "failed") {
    // No form on a failed load: unreachable controls cannot submit stale or
    // empty values, and the dirty guard stayed disabled the whole time.
    return (
      <div className="max-w-2xl space-y-4">
        <h1 className="text-2xl font-bold">Edit Slide</h1>
        <p role="alert" className="text-[var(--brand-deep)]">
          {error}
        </p>
        <Button type="button" variant="outline" className="min-h-11" asChild>
          <Link href="/cms/dashboard/homepage-slides">Kembali ke daftar</Link>
        </Button>
      </div>
    );
  }

  return (
    <form
      aria-labelledby="slide-form-title"
      className="mx-auto w-full max-w-6xl space-y-6"
      onSubmit={(event) => {
        event.preventDefault();
        const errors = validateSlide(form, !slideId);
        setFieldErrors(Object.keys(errors).length > 0 ? errors : null);
        if (Object.keys(errors).length > 0) return;
        void submit(async () => {
          if (slideId) {
            const payload: Record<string, unknown> = {
              image_alt: form.image_alt.trim(),
              title: form.title.trim(),
              description: form.description.trim(),
              button_label: form.button_label.trim() || null,
              button_url: form.button_url.trim() || null,
              sort_order: form.sort_order,
              is_active: form.is_active,
            };
            // Omit media_file_id unless a replacement was picked: resending
            // the unchanged id would re-validate a trashed/missing media row
            // and block permitted text repairs or deactivation.
            if (selectedMedia) payload.media_file_id = form.media_file_id;
            await adminUpdate<AdminResourceResponse<AdminHomepageSlide>>(
              "admin/homepage-slides",
              slideId,
              payload,
            );
          } else {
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
          }
        });
      }}
    >
      <header className="space-y-2 border-b pb-6">
        <Link href="/cms/dashboard/homepage-slides" className="inline-flex min-h-11 items-center text-sm font-medium text-muted-foreground hover:text-foreground">
          Kembali ke daftar slide
        </Link>
        <h1 id="slide-form-title" className="text-2xl font-bold tracking-tight">
          {slideId ? "Edit Slide" : "Tambah Slide"}
        </h1>
        <p className="text-sm text-muted-foreground">Atur gambar dan informasi yang ditampilkan pada slider beranda.</p>
      </header>
      {error && (
        <p role="alert" className="text-[var(--brand-deep)]">
          {error}
        </p>
      )}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)] lg:items-start">
        <section aria-labelledby="slide-content-title" className="space-y-5 rounded-xl border bg-card p-5 text-card-foreground sm:p-6">
          <div className="space-y-1">
            <h2 id="slide-content-title" className="text-lg font-semibold">Konten slide</h2>
            <p className="text-sm text-muted-foreground">Tulis informasi yang akan dibaca pengunjung di beranda.</p>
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

          <fieldset className="space-y-4 border-t pt-5">
            <legend className="text-sm font-semibold">Tombol tautan (opsional)</legend>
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
        </section>

        <div className="min-w-0 space-y-6">
          <section aria-labelledby="slide-media-title" className="space-y-5 rounded-xl border bg-card p-5 text-card-foreground sm:p-6">
            <div className="space-y-1">
              <h2 id="slide-media-title" className="text-lg font-semibold">Media slide</h2>
              <p className="text-sm text-muted-foreground">Pilih gambar yang mendukung informasi slide.</p>
            </div>
            <div className="space-y-2">
              {/* A picker button is not a labeled form control; an associated Label
                  would override its accessible name, so render a plain heading. */}
              <Label>Gambar slide</Label>
              <div className="flex flex-wrap items-center gap-3">
                <Button type="button" variant="outline" className="min-h-11" disabled={uploading || saving} onClick={() => uploadInput.current?.click()}>
                  Unggah gambar
                </Button>
                <Button type="button" variant="outline" className="min-h-11" disabled={uploading} onClick={() => setPickerOpen(true)}>
                  {selectedMedia || (slideId && loadedSlide?.image_url) ? "Ganti gambar" : "Pilih gambar"}
                </Button>
                {selectedMedia && (
                  <span className="min-w-0 break-all text-sm text-muted-foreground">
                    {selectedMedia.original_name}
                  </span>
                )}
              </div>
              <div>
                <Label htmlFor="slide_upload" className="sr-only">Foto unggahan</Label>
                <input
                  ref={uploadInput}
                  id="slide_upload"
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  tabIndex={-1}
                  disabled={uploading}
                  className="sr-only"
                  onChange={(e) => {
                    void handleUploadSlide(e.target.files?.[0]);
                    e.target.value = "";
                  }}
                />
              </div>
              {!selectedMedia && slideId && (!loadedSlide?.image_url || previewFailed) && (
                <p className="text-[var(--brand-deep)]">
                  Gambar tidak tersedia. Pilih gambar pengganti untuk memulihkan
                  slide ini.
                </p>
              )}
              {previewSrc ? (
                <Image
                  key={previewSrc}
                  src={previewSrc}
                  alt={form.image_alt || selectedMedia?.original_name || "Pratinjau slide"}
                  width={1600}
                  height={700}
                  unoptimized
                  className="aspect-[16/7] w-full rounded-lg border object-cover"
                  onError={() => setPreviewFailed(true)}
                />
              ) : !slideId && (
                <div className="flex aspect-[16/7] items-center justify-center rounded-lg border border-dashed bg-muted/40 p-4 text-center text-sm text-muted-foreground">
                  Pratinjau gambar akan muncul setelah gambar dipilih.
                </div>
              )}
              {mediaError && <FieldError id="media-selection-error" message={mediaError} />}
              {uploading && <p role="status" className="text-sm text-muted-foreground">Mengunggah gambar...</p>}
              {localErrors.media_file_id && (
                <FieldError id="media_file_id-error" message={localErrors.media_file_id} />
              )}
              <p className="text-sm text-muted-foreground">
                JPEG, PNG, atau WebP. Unggahan baru otomatis tersimpan di Media Library;
                gambar disarankan 1600x700 piksel. PNG/WebP wajib dipastikan gambar statis;
                validasi server bersifat final.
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
          </section>

          <section aria-labelledby="slide-display-title" className="space-y-5 rounded-xl border bg-card p-5 text-card-foreground sm:p-6">
            <div className="space-y-1">
              <h2 id="slide-display-title" className="text-lg font-semibold">Pengaturan tampilan</h2>
              <p className="text-sm text-muted-foreground">Tentukan urutan dan status slide di beranda.</p>
            </div>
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

            <div className="flex min-h-11 items-center gap-3 rounded-lg bg-muted/50 px-4 py-2">
              <input
                id="is_active"
                type="checkbox"
                checked={form.is_active}
                onChange={(e) => setField("is_active", e.target.checked)}
              />
              <Label htmlFor="is_active" className="min-h-11">Aktifkan slide</Label>
            </div>
          </section>
        </div>
      </div>

      <div className="flex flex-wrap gap-3 border-t pt-5">
        <Button type="submit" className="min-h-11" disabled={saving || uploading}>
          {saving ? "Menyimpan..." : uploading ? "Mengunggah..." : "Simpan"}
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
