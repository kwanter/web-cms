import { GalleryScreen } from "@/components/public-pages";
import { getGallery } from "@/lib/cms-client";
import { mapGalleryScreenData } from "@/lib/cms-mappers";

export default async function GalleryPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string }>;
}) {
  const { page } = await searchParams;
  const pageNum = Math.max(1, Number(page) || 1);
  const gallery = await getGallery(pageNum);

  return (
    <GalleryScreen
      data={mapGalleryScreenData(gallery.data, {
        currentPage: gallery.current_page,
        lastPage: gallery.last_page,
      })}
    />
  );
}
