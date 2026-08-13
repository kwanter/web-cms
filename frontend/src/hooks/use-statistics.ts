"use client";

import { useState } from "react";
import { toast } from "sonner";

import { useAdminResource } from "@/hooks/use-admin-resource";
import { adminDelete, adminList, syncCaseStatistics } from "@/lib/cms-admin-client";
import {
  calcPaginationRange,
  currentStatisticMonth,
  currentStatisticYear,
} from "@/lib/statistics-utils";

import type { AdminCaseStatistic, AdminPaginatedResponse } from "@/lib/cms-admin-types";

export function useStatistics() {
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(15);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [rangeStart, setRangeStart] = useState(0);
  const [rangeEnd, setRangeEnd] = useState(0);
  const [search, setSearch] = useState("");
  const [deleteTarget, setDeleteTarget] = useState<AdminCaseStatistic | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [syncOpen, setSyncOpen] = useState(false);
  const [syncMonth, setSyncMonth] = useState(currentStatisticMonth());
  const [syncYear, setSyncYear] = useState(currentStatisticYear());
  const [syncing, setSyncing] = useState(false);

  const { data: itemData, loading, refresh } = useAdminResource<AdminCaseStatistic[]>(
    async () => {
      const params: Record<string, string | number | undefined> = { page, per_page: perPage };
      if (search) params.search = search;

      const res = await adminList<AdminPaginatedResponse<AdminCaseStatistic>>(
        "admin/case-statistics",
        params,
      );
      if (res.meta) {
        setTotalPages(res.meta.last_page);
        setTotal(res.meta.total);
        const { start, end } = calcPaginationRange(res.meta);
        setRangeStart(start);
        setRangeEnd(end);
      }
      return Array.isArray(res.data) ? res.data : [];
    },
    [page, search, perPage],
  );
  const items = itemData ?? [];

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await adminDelete("admin/case-statistics", deleteTarget.id);
      setDeleteTarget(null);
      refresh();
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
      refresh();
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
    totalPages,
    total,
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
