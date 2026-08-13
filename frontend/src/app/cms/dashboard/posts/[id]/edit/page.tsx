"use client";

import { useParams } from "next/navigation";

import { WpEditorScreen } from "@/components/cms/wp-editor/wp-editor-screen";

export default function EditPostPage() {
  const { id } = useParams<{ id: string }>();
  return <WpEditorScreen type="post" id={Number(id)} />;
}
