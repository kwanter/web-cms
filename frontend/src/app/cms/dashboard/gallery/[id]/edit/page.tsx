"use client";

import { use } from "react";

import GalleryEditor from "@/components/cms/gallery-editor";

export default function EditGalleryPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  return <GalleryEditor galleryId={Number(id)} />;
}
