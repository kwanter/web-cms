"use client";

import { useParams } from "next/navigation";

import GalleryEditor from "@/components/cms/gallery-editor";

export default function EditGalleryPage() {
  const { id } = useParams<{ id: string }>();
  return <GalleryEditor galleryId={Number(id)} />;
}
