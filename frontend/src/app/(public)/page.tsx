import { HomeScreen } from "@/components/public-pages";
import { getHomepage, getLatestMaklumatPosts } from "@/lib/cms-client";
import { mapHomeScreenData } from "@/lib/cms-mappers";

export default async function HomePage() {
  const [homepage, maklumatPosts] = await Promise.all([
    getHomepage(),
    getLatestMaklumatPosts(2),
  ]);
  const homeData = mapHomeScreenData(homepage, maklumatPosts);

  return <HomeScreen data={homeData} />;
}