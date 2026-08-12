import { formatDate, toPlainExcerpt } from "./shared";

import type { ApiPageDetailResponse, StaticPageScreenData } from "@/lib/cms-types";

export function mapStaticPageScreenData(
  payload: ApiPageDetailResponse,
): StaticPageScreenData {
  const { page } = payload;

  const isKetuaPage = page.slug === "pengantar-ketua";

  return {
    variant: isKetuaPage ? "ketua" : "default",
    breadcrumb: isKetuaPage ? "Beranda / Pengantar Ketua" : "Beranda / Halaman",
    title: page.title,
    description: toPlainExcerpt(page.excerpt, page.content, 160),
    metaItems: isKetuaPage
      ? [
          { label: "Diperbarui", value: formatDate(page.published_at) },
          { label: "Halaman", value: "Resmi" },
        ]
      : [
          { label: "Tanggal", value: formatDate(page.published_at) },
          { label: "Penulis", value: page.author?.name ?? "Admin PN Tanah Grogot" },
        ],
    bodyHtml: page.content ?? "<p>Konten halaman belum tersedia.</p>",
  };
}
