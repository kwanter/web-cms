import { getApplications } from "@/lib/cms-client";
import { mapApplicationsScreenData } from "@/lib/cms-mappers";
import { ApplicationsScreen } from "@/components/public-pages";

export default async function ApplicationsPage() {
  const applications = await getApplications();

  return <ApplicationsScreen data={mapApplicationsScreenData(applications)} />;
}
