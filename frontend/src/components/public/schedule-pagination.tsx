"use client";

import PaginationControl from "@/components/public/pagination-control";

export default function SchedulePagination({
  currentPage,
  lastPage,
}: {
  currentPage: number;
  lastPage: number;
}) {
  return (
    <PaginationControl
      basePath="/jadwal-sidang"
      currentPage={currentPage}
      lastPage={lastPage}
      classPrefix="schedule-pagination"
    />
  );
}
