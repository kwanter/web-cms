import { redirect } from "next/navigation";

import { GalleryScreen } from "@/components/public-pages";
import { getGallery } from "@/lib/cms-client";
import { mapGalleryScreenData } from "@/lib/cms-mappers";
import {
  clampPage,
  isPastLastPage,
  pageHref,
  parseGalleryType,
  parsePageParam,
} from "@/lib/public-page";

export default async function GalleryPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string; type?: string }>;
}) {
  const { page, type } = await searchParams;
  const requested = parsePageParam(page);
  const activeType = parseGalleryType(type);
  const gallery = await getGallery(requested, activeType);

  // Past the end there is nothing to page through: send the reader to the
  // real last page instead of an empty grid with no way back.
  if (isPastLastPage(requested, gallery.last_page)) {
    redirect(
      pageHref("/galeri", clampPage(requested, gallery.last_page), {
        type: activeType === "all" ? undefined : activeType,
      }),
    );
  }

  return (
    <GalleryScreen
      data={mapGalleryScreenData(gallery.data, {
        currentPage: gallery.current_page,
        lastPage: gallery.last_page,
        activeType,
        counts: gallery.counts,
      })}
    />
  );
}
