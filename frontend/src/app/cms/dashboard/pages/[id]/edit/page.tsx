"use client";

import { useParams } from "next/navigation";

import { WpEditorScreen } from "@/components/cms/wp-editor/wp-editor-screen";

export default function EditPagePage() {
  const { id } = useParams<{ id: string }>();
  return <WpEditorScreen type="page" id={Number(id)} />;
}
