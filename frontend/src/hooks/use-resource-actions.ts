"use client";

import { useCallback, useRef, useState } from "react";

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

type RowAction = "duplicate" | "restore";

export interface UseResourceActionsResult<T extends Identifiable> {
  deleteTarget: T | null;
  deleting: boolean;
  /**
   * Rows with a duplicate request in flight. A `Set` rather than one id:
   * two rows can be busy at once, and each must keep its own control disabled
   * until its own request settles.
   */
  duplicatingIds: ReadonlySet<number>;
  /** Rows with a restore request in flight. */
  restoringIds: ReadonlySet<number>;
  /** Last failed action, rendered by the list shell. */
  error: string | null;
  requestDelete: (item: T) => void;
  cancelDelete: () => void;
  confirmDelete: () => Promise<void>;
  duplicate: (item: T) => Promise<void>;
  restore: (item: T) => Promise<void>;
}

function messageOf(caught: unknown, fallback: string): string {
  return caught instanceof Error && caught.message !== "" ? caught.message : fallback;
}

/**
 * Delete/duplicate/restore state + handlers shared by dashboard list pages.
 *
 * Busy state is tracked per row in a ref (the synchronous guard) mirrored into
 * state (the render value). The previous array-based version pushed the same id
 * twice on a double click, then had both `finally` blocks remove it — so a row
 * re-enabled while one of its requests was still running. Failures used to be
 * swallowed; they now land in `error` so the list can show them.
 */
export function useResourceActions<T extends Identifiable>({
  basePath,
  refetch,
}: UseResourceActionsOptions): UseResourceActionsResult<T> {
  const [deleteTarget, setDeleteTarget] = useState<T | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const deletingRef = useRef(false);
  const busyRef = useRef<Record<RowAction, Set<number>>>({
    duplicate: new Set(),
    restore: new Set(),
  });
  const [busy, setBusy] = useState<Record<RowAction, ReadonlySet<number>>>({
    duplicate: new Set(),
    restore: new Set(),
  });

  const begin = useCallback((action: RowAction, id: number): boolean => {
    if (busyRef.current[action].has(id)) return false;
    busyRef.current[action].add(id);
    setBusy((current) => ({ ...current, [action]: new Set(busyRef.current[action]) }));
    return true;
  }, []);

  const end = useCallback((action: RowAction, id: number) => {
    busyRef.current[action].delete(id);
    setBusy((current) => ({ ...current, [action]: new Set(busyRef.current[action]) }));
  }, []);

  const requestDelete = useCallback((item: T) => {
    setError(null);
    setDeleteTarget(item);
  }, []);

  const cancelDelete = useCallback(() => {
    // A dismissed dialog must not leave its failure on the list banner.
    setDeleteTarget(null);
    setError(null);
  }, []);

  const confirmDelete = useCallback(async () => {
    if (!deleteTarget || deletingRef.current) return;
    const target = deleteTarget;
    deletingRef.current = true;
    setError(null);
    setDeleting(true);
    try {
      await adminDelete(basePath, target.id);
      // A new target may supersede this request while it is in flight; clear
      // the dialog only when it still shows the item this request deleted.
      setDeleteTarget((current) => (current?.id === target.id ? null : current));
      refetch();
    } catch (caught) {
      // Keep the dialog open so the operator can retry or cancel.
      setError(messageOf(caught, "Gagal menghapus. Coba lagi."));
    } finally {
      deletingRef.current = false;
      setDeleting(false);
    }
  }, [basePath, deleteTarget, refetch]);

  const runRowAction = useCallback(
    async (action: RowAction, id: number, run: () => Promise<unknown>, fallback: string) => {
      if (!begin(action, id)) return;
      setError(null);
      try {
        await run();
        refetch();
      } catch (caught) {
        setError(messageOf(caught, fallback));
      } finally {
        end(action, id);
      }
    },
    [begin, end, refetch],
  );

  const duplicate = useCallback(
    (item: T) =>
      runRowAction(
        "duplicate",
        item.id,
        () => adminDuplicate(basePath, item.id),
        "Gagal menduplikat. Coba lagi.",
      ),
    [basePath, runRowAction],
  );

  const restore = useCallback(
    (item: T) =>
      runRowAction(
        "restore",
        item.id,
        () => adminRestore(basePath, item.id),
        "Gagal memulihkan. Coba lagi.",
      ),
    [basePath, runRowAction],
  );

  return {
    deleteTarget,
    deleting,
    duplicatingIds: busy.duplicate,
    restoringIds: busy.restore,
    error,
    requestDelete,
    cancelDelete,
    confirmDelete,
    duplicate,
    restore,
  };
}
