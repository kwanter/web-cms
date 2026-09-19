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
  const [duplicatingId, setDuplicatingId] = useState<number | null>(null);
  const [restoringId, setRestoringId] = useState<number | null>(null);

  const requestDelete = useCallback((item: T) => setDeleteTarget(item), []);
  const cancelDelete = useCallback(() => setDeleteTarget(null), []);

  const confirmDelete = useCallback(async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await adminDelete(basePath, deleteTarget.id);
      setDeleteTarget(null);
      refetch();
    } catch {
      // Error handled by admin client
    } finally {
      setDeleting(false);
    }
  }, [basePath, deleteTarget, refetch]);

  const duplicate = useCallback(
    async (item: T) => {
      setDuplicatingId(item.id);
      try {
        await adminDuplicate(basePath, item.id);
        refetch();
      } catch {
        // Error handled by admin client
      } finally {
        setDuplicatingId(null);
      }
    },
    [basePath, refetch],
  );

  const restore = useCallback(
    async (item: T) => {
      setRestoringId(item.id);
      try {
        await adminRestore(basePath, item.id);
        refetch();
      } catch {
        // Error handled by admin client
      } finally {
        setRestoringId(null);
      }
    },
    [basePath, refetch],
  );

  return {
    deleteTarget,
    deleting,
    duplicatingId,
    restoringId,
    requestDelete,
    cancelDelete,
    confirmDelete,
    duplicate,
    restore,
  };
}
