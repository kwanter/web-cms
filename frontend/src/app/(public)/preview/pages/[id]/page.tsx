import { notFound } from "next/navigation";

import { StaticPageScreen } from "@/components/public-pages";
import { getPreviewPage } from "@/lib/cms-client";
import { mapStaticPageScreenData } from "@/lib/cms-mappers";

/** Intentionally dynamic: query/signature-driven; no stale Full Route Cache reuse. */
export const dynamic = "force-dynamic";


export default async function PreviewPagePage({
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

  const payload = await getPreviewPage(id, signature, expires);

  if (!payload) {
    notFound();
  }

  return (
    <StaticPageScreen
      data={mapStaticPageScreenData(payload)}
      previewProof={{ kind: "pages", id, expires, signature }}
    />
  );
}
