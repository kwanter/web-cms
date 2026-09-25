export type WpContentType = "post" | "page";
export type WpStatus = "draft" | "published" | "scheduled";
export type WpSaveState = "idle" | "loading" | "dirty" | "saving" | "saved" | "error";

export type WpEditorDocument = {
  id?: number;
  type: WpContentType;
  title: string;
  slug: string;
  excerpt: string;
  contentHtml: string;
  status: WpStatus;
  publishedAt: string | null;
  typeCategory: string;
  categories: string[];
  tags: string[];
  featuredImagePath: string | null;
  videoUrl: string | null;
  /** Document-level PDF viewer toggle (spec-feature-pdf-viewer-toggle §3.1). */
  pdfViewerEnabled: boolean;
};

export type WpEditorScreenProps = {
  type: WpContentType;
  id?: number;
};

export type WpDocumentPatch = Partial<Omit<WpEditorDocument, "type" | "id">>;

export const WP_POST_CATEGORY_OPTIONS = [
  { value: "berita", label: "Berita" },
  { value: "pengumuman", label: "Pengumuman" },
  { value: "artikel", label: "Artikel" },
  { value: "liputan", label: "Liputan" },
  { value: "kegiatan", label: "Kegiatan" },
  { value: "prestasi", label: "Prestasi" },
  { value: "ucapan", label: "Ucapan" },
  { value: "relaas", label: "Relaas" },
  { value: "maklumat", label: "Maklumat" },
  { value: "lelang", label: "Lelang" },
] as const;
