import { ApplicationsScreen } from "@/components/public-pages";
import { getApplications } from "@/lib/cms-client";
import { mapApplicationsScreenData } from "@/lib/cms-mappers";

export default async function ApplicationsPage() {
  const applications = await getApplications();

  return <ApplicationsScreen data={mapApplicationsScreenData(applications)} />;
}
