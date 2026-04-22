import { notFound } from "next/navigation";

import { NewsDetailScreen } from "@/components/public-pages";
import { getPost } from "@/lib/cms-client";
import { mapPostDetailScreenData } from "@/lib/cms-mappers";

export default async function PengumumanDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const post = await getPost(slug);

  if (!post) {
    notFound();
  }

  return <NewsDetailScreen data={mapPostDetailScreenData(post)} />;
}
