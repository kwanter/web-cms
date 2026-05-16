"use client";

import { use } from "react";

import PageEditor from "@/components/cms/page-editor";

export default function EditClassicPagePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  return <PageEditor pageId={Number(id)} />;
}
