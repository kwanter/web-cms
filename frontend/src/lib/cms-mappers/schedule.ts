import type { ApiSippSchedule, ScheduleScreenData } from "@/lib/cms-types";

export function mapScheduleScreenData(
  schedules: ApiSippSchedule[],
  filters: { date?: string; keyword?: string },
  pagination: { currentPage: number; lastPage: number; perPage: number; total: number } | null,
): ScheduleScreenData {
  const date = filters.date ?? "";
  const keyword = filters.keyword ?? "";

  return {
    breadcrumb: "Beranda / Jadwal Sidang",
    title: "Pencarian jadwal sidang",
    description: "Data jadwal sidang terbaru yang disinkronkan dari SIPP PN Tanah Grogot.",
    date,
    keyword,
    hasFilters: date.trim().length > 0 || keyword.trim().length > 0,
    items: schedules.map((item) => ({
      case_number: item.case_number,
      agenda: item.agenda ?? "-",
      hearing_date: item.hearing_date ?? "",
      hearing_time: item.hearing_time ?? null,
      courtroom: item.courtroom ?? null,
      parties_summary: item.parties_summary ?? null,
    })),
    pagination,
  };
}
