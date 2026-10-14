import { notFound } from "next/navigation";

import { StaticPageScreen } from "@/components/public-pages";
import { getChrome, getPreviewPage } from "@/lib/cms-client";
import { mapChromeViewModel, mapStaticPageScreenData } from "@/lib/cms-mappers";
import { mapKetuaProfile } from "@/lib/cms-mappers/shared";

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

  const ketuaProfile =
    payload.page.slug === "pengantar-ketua"
      ? mapKetuaProfile(mapChromeViewModel(await getChrome(), { header: [], footer: [] }).settings)
      : undefined;

  return (
    <StaticPageScreen
      data={mapStaticPageScreenData(payload, ketuaProfile)}
      previewProof={{ kind: "pages", id, expires, signature }}
    />
  );
}
