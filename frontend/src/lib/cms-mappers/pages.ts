import { formatDate } from "./shared";
import { toBreakableText } from "./text-utils";

import type { ApiPageDetailResponse, KetuaProfile, StaticPageScreenData } from "@/lib/cms-types";

export function mapStaticPageScreenData(
  payload: ApiPageDetailResponse,
  ketuaProfile?: KetuaProfile,
): StaticPageScreenData {
  const { page } = payload;

  const isKetuaPage = page.slug === "pengantar-ketua";

  return {
    variant: isKetuaPage ? "ketua" : "default",
    breadcrumb: isKetuaPage ? "Pengantar Ketua" : "Halaman",
    title: toBreakableText(page.title),
    // Static pages render their full body directly below the heading, so an
    // auto-truncated excerpt here only repeats the content.
    description: "",
    metaItems: isKetuaPage
      ? [{ label: "Diperbarui", value: formatDate(page.published_at) }]
      : [
          { label: "Tanggal", value: formatDate(page.published_at) },
          { label: "Penulis", value: page.author?.name ?? "Admin PN Tanah Grogot" },
        ],
    bodyHtml: page.content ?? "<p>Konten halaman belum tersedia.</p>",
    pdfViewerEnabled: page.pdf_viewer_enabled ?? true,
    ketuaProfile: isKetuaPage ? (ketuaProfile ?? null) : null,
  };
}
