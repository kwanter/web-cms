"use client";

import dynamic from "next/dynamic";
import { useParams } from "next/navigation";

// TipTap + editor deps are heavy; keep them out of the route chunk and the
// server bundle (the editor is browser-only).
const WpEditorScreen = dynamic(
  () =>
    import("@/components/cms/wp-editor/wp-editor-screen").then(
      (m) => m.WpEditorScreen,
    ),
  {
    ssr: false,
    loading: () => <p className="p-6 text-sm text-slate-500">Memuat editor…</p>,
  },
);

export default function EditPostPage() {
  const { id } = useParams<{ id: string }>();
  return <WpEditorScreen type="post" id={Number(id)} />;
}
