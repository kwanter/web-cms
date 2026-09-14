import { formatDate, toPlainExcerpt } from "./shared";

import type { ApiPageDetailResponse, StaticPageScreenData } from "@/lib/cms-types";

export function mapStaticPageScreenData(
  payload: ApiPageDetailResponse,
  options: { introDescription?: boolean } = {},
): StaticPageScreenData {
  const { page } = payload;

  const isKetuaPage = page.slug === "pengantar-ketua";

  return {
    variant: isKetuaPage ? "ketua" : "default",
    breadcrumb: isKetuaPage ? "Pengantar Ketua" : "Halaman",
    title: page.title,
    // Operator preference: these pages read without the auto-generated intro
    // summary line (it repeated the body / source info). Preview surfaces pass
    // introDescription: false for the same reason — the full body renders
    // right below.
    description:
      options.introDescription === false ||
      isKetuaPage ||
      page.slug === "profil-layanan"
        ? ""
        : toPlainExcerpt(page.excerpt, page.content, 160),
    metaItems: isKetuaPage
      ? [{ label: "Diperbarui", value: formatDate(page.published_at) }]
      : [
          { label: "Tanggal", value: formatDate(page.published_at) },
          { label: "Penulis", value: page.author?.name ?? "Admin PN Tanah Grogot" },
        ],
    bodyHtml: page.content ?? "<p>Konten halaman belum tersedia.</p>",
  };
}
