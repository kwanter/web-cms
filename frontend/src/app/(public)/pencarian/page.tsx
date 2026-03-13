import { searchPublicContent } from "@/lib/cms-client";
import { mapSearchScreenData } from "@/lib/cms-mappers";
import { SearchScreen } from "@/components/public-pages";

export default async function SearchPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string | string[] }>;
}) {
  const params = await searchParams;
  const query = Array.isArray(params.q) ? params.q[0] : params.q ?? "";
  const results = await searchPublicContent(query);

  return <SearchScreen data={mapSearchScreenData(results)} />;
}
