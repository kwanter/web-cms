"use client";

import { use } from "react";

import { WpEditorScreen } from "@/components/cms/wp-editor/wp-editor-screen";

export default function EditWpPagePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  return <WpEditorScreen type="page" id={Number(id)} />;
}
