import { ScheduleScreen } from "@/components/public-pages";
import { getJadwalSidang } from "@/lib/cms-client";
import { mapScheduleScreenData } from "@/lib/cms-mappers";

/** Intentionally dynamic: query/signature-driven; no stale Full Route Cache reuse. */
export const dynamic = "force-dynamic";


export default async function SchedulePage({
  searchParams,
}: {
  searchParams: Promise<{ date?: string; keyword?: string; page?: string }>;
}) {
  const { date, keyword, page } = await searchParams;
  const schedules = await getJadwalSidang({
    date,
    keyword,
    page: page ? Number(page) : undefined,
  });

  const pagination =
    "current_page" in schedules
      ? {
          currentPage: schedules.current_page,
          lastPage: schedules.last_page,
          perPage: schedules.per_page,
          total: schedules.total,
        }
      : null;

  return (
    <ScheduleScreen
      data={mapScheduleScreenData(schedules.data, { date, keyword }, pagination)}
    />
  );
}
