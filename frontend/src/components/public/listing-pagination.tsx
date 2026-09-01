"use client";

import PaginationControl from "@/components/public/pagination-control";

import type { ListingScreenData } from "@/lib/cms-types";

export default function ListingPagination({ data }: { data: ListingScreenData }) {
  return (
    <PaginationControl
      basePath={data.basePath ?? ""}
      currentPage={data.current_page ?? 1}
      lastPage={data.last_page ?? 1}
      classPrefix="listing-pagination"
    />
  );
}
