"use client";

import { useState } from "react";
import { toast } from "sonner";

import { usePaginatedList } from "@/hooks/use-paginated-list";
import {
  adminList,
  softDeleteGalleryItem,
  forceDeleteGalleryItem,
} from "@/lib/cms-admin-client";

import type { AdminGalleryItem, AdminPaginatedResponse } from "@/lib/cms-admin-types";

export function useGalleryManager() {
  const [deleteTarget, setDeleteTarget] = useState<AdminGalleryItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  const {
    data: items,
    meta,
    loading,
    error,
    refetch,
    page,
    filters,
    setPage,
    setFilter,
  } = usePaginatedList<AdminGalleryItem>({
    fetcher: (params, signal) =>
      adminList<AdminPaginatedResponse<AdminGalleryItem>>(
        "admin/gallery",
        {
          page: params.page,
          is_active: params.is_active !== undefined
            ? Number(params.is_active)
            : undefined,
        },
        signal,
      ),
  });

  const statusFilter = filters.is_active === undefined
    ? null
    : Number(filters.is_active) === 1;

  // Filter + reset to first page in one call
  const applyStatusFilter = (value: boolean | null) => {
    setFilter(
      "is_active",
      value === null ? undefined : value ? "1" : "0",
    );
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await softDeleteGalleryItem(deleteTarget.id);
      toast.success("Item dipindahkan ke Sampah");
      setDeleteTarget(null);
      refetch();
    } catch {
      // Error handled by admin client
    } finally {
      setDeleting(false);
    }
  };

  const handleForceDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await forceDeleteGalleryItem(deleteTarget.id);
      toast.success("Item dihapus permanen");
      setDeleteTarget(null);
      refetch();
    } catch {
      // Error handled by admin client
    } finally {
      setDeleting(false);
    }
  };

  return {
    items,
    loading,
    error,
    refresh: refetch,
    page,
    totalPages: meta.last_page,
    total: meta.total,
    statusFilter,
    applyStatusFilter,
    setPage,
    deleteTarget,
    setDeleteTarget,
    deleting,
    handleDelete,
    handleForceDelete,
  };
}
