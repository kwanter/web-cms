import { getGallery } from "@/lib/cms-client";
import { mapGalleryScreenData } from "@/lib/cms-mappers";
import { GalleryScreen } from "@/components/public-pages";

export default async function GalleryPage() {
  const gallery = await getGallery();

  return <GalleryScreen data={mapGalleryScreenData(gallery.data)} />;
}
