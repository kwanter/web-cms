"use client";

import { useState } from "react";
import { toast } from "sonner";

import { usePaginatedList } from "@/hooks/use-paginated-list";
import { adminDelete, adminList, syncCaseStatistics } from "@/lib/cms-admin-client";
import {
  calcPaginationRange,
  currentStatisticMonth,
  currentStatisticYear,
} from "@/lib/statistics-utils";

import type { AdminCaseStatistic, AdminPaginatedResponse } from "@/lib/cms-admin-types";

export function useStatistics() {
  const [deleteTarget, setDeleteTarget] = useState<AdminCaseStatistic | null>(null);
  const [deleting, setDeleting] = useState(false);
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

  const { start: rangeStart, end: rangeEnd } = calcPaginationRange(meta);

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await adminDelete("admin/case-statistics", deleteTarget.id);
      setDeleteTarget(null);
      refetch();
    } catch {
      // Error handled by admin client
    } finally {
      setDeleting(false);
    }
  };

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
    deleteTarget,
    setDeleteTarget,
    deleting,
    handleDelete,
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
