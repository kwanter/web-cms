"use client";

import { useCallback, useState } from "react";

import { adminDelete, adminDuplicate, adminRestore } from "@/lib/cms-admin-client";

interface Identifiable {
  id: number;
}

interface UseResourceActionsOptions {
  /** Admin API path prefix, e.g. "admin/posts". */
  basePath: string;
  /** Refetch callback from usePaginatedList. */
  refetch: () => void;
}

export interface UseResourceActionsResult<T extends Identifiable> {
  deleteTarget: T | null;
  deleting: boolean;
  duplicatingId: number | null;
  restoringId: number | null;
  requestDelete: (item: T) => void;
  cancelDelete: () => void;
  confirmDelete: () => Promise<void>;
  duplicate: (item: T) => Promise<void>;
  restore: (item: T) => Promise<void>;
}

/**
 * Delete/duplicate/restore state + handlers shared by dashboard list pages.
 * Errors are handled inside the admin client; callers only track busy state.
 */
export function useResourceActions<T extends Identifiable>({
  basePath,
  refetch,
}: UseResourceActionsOptions): UseResourceActionsResult<T> {
  const [deleteTarget, setDeleteTarget] = useState<T | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [duplicatingIds, setDuplicatingIds] = useState<number[]>([]);
  const [restoringIds, setRestoringIds] = useState<number[]>([]);

  const requestDelete = useCallback((item: T) => setDeleteTarget(item), []);
  const cancelDelete = useCallback(() => setDeleteTarget(null), []);

  const confirmDelete = useCallback(async () => {
    if (!deleteTarget) return;
    const target = deleteTarget;
    setDeleting(true);
    try {
      await adminDelete(basePath, target.id);
      // A new target may supersede this request while it is in flight; clear
      // the dialog only when it still shows the item this request deleted.
      setDeleteTarget((current) => (current?.id === target.id ? null : current));
      refetch();
    } catch {
      // Error handled by admin client
    } finally {
      setDeleting(false);
    }
  }, [basePath, deleteTarget, refetch]);

  const duplicate = useCallback(
    async (item: T) => {
      setDuplicatingIds((ids) => [...ids, item.id]);
      try {
        await adminDuplicate(basePath, item.id);
        refetch();
      } catch {
        // Error handled by admin client
      } finally {
        // Drop only this request's entry — an earlier completion must not
        // re-enable a row whose request is still pending.
        setDuplicatingIds((ids) => ids.filter((id) => id !== item.id));
      }
    },
    [basePath, refetch],
  );

  const restore = useCallback(
    async (item: T) => {
      setRestoringIds((ids) => [...ids, item.id]);
      try {
        await adminRestore(basePath, item.id);
        refetch();
      } catch {
        // Error handled by admin client
      } finally {
        // Same in-flight tracking as duplicate: clear only this request's id.
        setRestoringIds((ids) => ids.filter((id) => id !== item.id));
      }
    },
    [basePath, refetch],
  );

  return {
    deleteTarget,
    deleting,
    // Most recently requested still-busy row, derived from the in-flight ids.
    duplicatingId: duplicatingIds[duplicatingIds.length - 1] ?? null,
    restoringId: restoringIds[restoringIds.length - 1] ?? null,
    requestDelete,
    cancelDelete,
    confirmDelete,
    duplicate,
    restore,
  };
}
