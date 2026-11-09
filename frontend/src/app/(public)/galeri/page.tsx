import { redirect } from "next/navigation";

import { GalleryScreen } from "@/components/public-pages";
import { getGallery } from "@/lib/cms-client";
import { mapGalleryScreenData } from "@/lib/cms-mappers";
import { clampPage, isPastLastPage, pageHref, parsePageParam } from "@/lib/public-page";

export default async function GalleryPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string }>;
}) {
  const { page } = await searchParams;
  const requested = parsePageParam(page);
  const gallery = await getGallery(requested);

  // Past the end there is nothing to page through: send the reader to the
  // real last page instead of an empty grid with no way back.
  if (isPastLastPage(requested, gallery.last_page)) {
    redirect(pageHref("/galeri", clampPage(requested, gallery.last_page)));
  }

  return (
    <GalleryScreen
      data={mapGalleryScreenData(gallery.data, {
        currentPage: gallery.current_page,
        lastPage: gallery.last_page,
      })}
    />
  );
}
