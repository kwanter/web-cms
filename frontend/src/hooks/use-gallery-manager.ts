"use client";

import { useState } from "react";
import { toast } from "sonner";

import { useAdminResource } from "@/hooks/use-admin-resource";
import {
  adminList,
  softDeleteGalleryItem,
  forceDeleteGalleryItem,
} from "@/lib/cms-admin-client";

import type { AdminGalleryItem, AdminPaginatedResponse } from "@/lib/cms-admin-types";

export function useGalleryManager() {
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [statusFilter, setStatusFilter] = useState<boolean | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<AdminGalleryItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  const { data: itemData, loading, refresh } = useAdminResource<AdminGalleryItem[]>(
    async () => {
      const params: Record<string, string | number | undefined> = { page };
      if (statusFilter !== null) params.is_active = statusFilter ? 1 : 0;

      const res = await adminList<AdminPaginatedResponse<AdminGalleryItem>>(
        "admin/gallery",
        params,
      );
      if (res.meta) {
        setTotalPages(res.meta.last_page);
        setTotal(res.meta.total);
      }
      return Array.isArray(res.data) ? res.data : [];
    },
    [page, statusFilter],
  );
  const items = itemData ?? [];

  // Filter + reset to first page in one call
  const applyStatusFilter = (value: boolean | null) => {
    setStatusFilter(value);
    setPage(1);
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await softDeleteGalleryItem(deleteTarget.id);
      toast.success("Item dipindahkan ke Sampah");
      setDeleteTarget(null);
      refresh();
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
      refresh();
    } catch {
      // Error handled by admin client
    } finally {
      setDeleting(false);
    }
  };

  return {
    items,
    loading,
    refresh,
    page,
    totalPages,
    total,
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
