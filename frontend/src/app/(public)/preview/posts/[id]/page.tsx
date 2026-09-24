import { notFound } from "next/navigation";

import { NewsDetailScreen } from "@/components/public-pages";
import { getPreviewPost } from "@/lib/cms-client";
import { mapPostDetailScreenData } from "@/lib/cms-mappers";

/** Intentionally dynamic: query/signature-driven; no stale Full Route Cache reuse. */
export const dynamic = "force-dynamic";


export default async function PreviewPostPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ signature?: string; expires?: string }>;
}) {
  const [{ id }, { signature, expires }] = await Promise.all([params, searchParams]);

  if (!signature || !expires) {
    notFound();
  }

  const payload = await getPreviewPost(id, signature, expires);

  if (!payload) {
    notFound();
  }

  return (
    <NewsDetailScreen
      data={mapPostDetailScreenData(payload, { introDescription: false })}
      previewProof={{ kind: "posts", id, expires, signature }}
    />
  );
}
