import { categoryLabel, categoryRoute } from "./shared";

import type { ApiSearchResponse, SearchScreenData } from "@/lib/cms-types";

/**
 * Maps search API response to the Search screen view model.
 *
 * @param response - Search API response with query and results
 * @returns Search screen data with formatted result items
 */
export function mapSearchScreenData(response: ApiSearchResponse): SearchScreenData {
  const hasQuery = response.query.trim().length > 0;

  return {
    breadcrumb: "Beranda / Pencarian",
    title: hasQuery
      ? `Ringkasan hasil: ${response.results.length} item ditemukan`
      : "Pencarian lintas konten publik",
    description: hasQuery
      ? `Hasil untuk kata kunci “${response.query}”.`
      : "Masukkan kata kunci untuk mencari berita, pengumuman, halaman, dan aplikasi.",
    query: response.query,
    hasQuery,
    results: response.results.map((item) => ({
      title: item.title,
      description: item.excerpt ?? undefined,
      meta: categoryLabel(item.type),
      href:
        item.type === "page"
          ? `/halaman/${item.slug}`
          : item.type === "application"
            ? "/aplikasi"
            : `${categoryRoute(item.type)}/${item.slug}`,
    })),
  };
}
