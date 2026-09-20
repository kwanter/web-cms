"use client";

import { useState } from "react";
import { toast } from "sonner";

import { usePaginatedList } from "@/hooks/use-paginated-list";
import { useResourceActions } from "@/hooks/use-resource-actions";
import { adminList, syncCaseStatistics } from "@/lib/cms-admin-client";
import {
  calcPaginationRange,
  currentStatisticMonth,
  currentStatisticYear,
} from "@/lib/statistics-utils";

import type { AdminCaseStatistic, AdminPaginatedResponse } from "@/lib/cms-admin-types";

export function useStatistics() {
  const [syncOpen, setSyncOpen] = useState(false);
  const [syncMonth, setSyncMonth] = useState(currentStatisticMonth());
  const [syncYear, setSyncYear] = useState(currentStatisticYear());
  const [syncing, setSyncing] = useState(false);

  const {
    data: items,
    meta,
    loading,
    refetch,
    page,
    search,
    filters,
    setPage,
    setSearch,
    setFilter,
  } = usePaginatedList<AdminCaseStatistic>({
    fetcher: (params, signal) =>
      adminList<AdminPaginatedResponse<AdminCaseStatistic>>(
        "admin/case-statistics",
        {
          page: params.page,
          per_page: Number(params.per_page ?? 15),
          search: params.search || undefined,
        },
        signal,
      ),
  });
  const perPage = Number(filters.per_page ?? 15);
  const setPerPage = (value: number) => setFilter("per_page", String(value));

  const actions = useResourceActions<AdminCaseStatistic>({
    basePath: "admin/case-statistics",
    refetch,
  });

  const { start: rangeStart, end: rangeEnd } = calcPaginationRange(meta);

  const handleSync = async () => {
    setSyncing(true);
    try {
      const result = await syncCaseStatistics(syncMonth, syncYear);
      toast.success(
        `${result.synced} data berhasil disinkronisasi untuk ${result.period}`,
      );
      setSyncOpen(false);
      refetch();
    } catch {
      toast.error("Gagal menyinkronkan data dari SIPP");
    } finally {
      setSyncing(false);
    }
  };

  return {
    page,
    setPage,
    perPage,
    setPerPage,
    totalPages: meta.last_page,
    total: meta.total,
    rangeStart,
    rangeEnd,
    search,
    setSearch,
    items,
    loading,
    actions,
    syncOpen,
    setSyncOpen,
    syncMonth,
    setSyncMonth,
    syncYear,
    setSyncYear,
    syncing,
    handleSync,
  };
}
