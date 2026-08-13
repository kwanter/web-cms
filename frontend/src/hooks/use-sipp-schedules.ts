"use client";

import { useCallback, useEffect, useState, type Dispatch, type SetStateAction } from "react";

import { useAdminResource } from "@/hooks/use-admin-resource";
import { getBrowserApiBase } from "@/lib/api-config";
import {
  AdminApiError,
  getSippScheduleStatus,
  syncSippSchedules,
} from "@/lib/cms-admin-client";
import { buildScheduleQuery, toTodayIso, type SyncAction } from "@/lib/sipp-utils";

import type {
  AdminIntegrationRun,
  AdminSippSchedule,
  AdminSippStatusResponse,
  AdminSippSyncConflictResponse,
} from "@/lib/cms-admin-types";

export interface UseSippSchedulesResult {
  sippRun: AdminIntegrationRun | null;
  stats: { total: number; active: number };
  schedules: AdminSippSchedule[];
  loading: boolean;
  page: number;
  totalPages: number;
  total: number;
  setPage: Dispatch<SetStateAction<number>>;
  date: string;
  setDate: (value: string) => void;
  search: string;
  setSearch: (value: string) => void;
  syncing: boolean;
  lockMessage: string | null;
  syncDateOpen: boolean;
  setSyncDateOpen: Dispatch<SetStateAction<boolean>>;
  syncDate: string;
  setSyncDate: Dispatch<SetStateAction<string>>;
  runSync: (action: SyncAction, selectedDate?: string) => Promise<void>;
}

export function useSippSchedules(): UseSippSchedulesResult {
  const [syncing, setSyncing] = useState(false);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [date, setDateState] = useState("");
  const [search, setSearchState] = useState("");
  const [syncDateOpen, setSyncDateOpen] = useState(false);
  const [syncDate, setSyncDate] = useState(toTodayIso);
  const [lockMessage, setLockMessage] = useState<string | null>(null);

  const { data: statusRes, refresh: refreshStatus } =
    useAdminResource<AdminSippStatusResponse>(() => getSippScheduleStatus(), []);
  const sippRun = statusRes?.data ?? null;
  const stats = statusRes?.stats ?? { total: 0, active: 0 };

  const { data: scheduleData, loading, refresh: refreshSchedules } =
    useAdminResource<AdminSippSchedule[]>(
      async () => {
        const params: Record<string, string | number> = { page };
        if (date) params.date = date;
        if (search) params.search = search;
        const query = buildScheduleQuery(params);
        const baseUrl = getBrowserApiBase();
        const res = await fetch(`${baseUrl}/admin/sipp-schedules?${query}`, {
          credentials: "include",
        });
        const data = await res.json();
        setPage(data.meta?.current_page ?? 1);
        setTotalPages(data.meta?.last_page ?? 1);
        setTotal(data.meta?.total ?? 0);
        return Array.isArray(data.data) ? data.data : [];
      },
      [page, date, search],
    );
  const schedules = scheduleData ?? [];

  // Changing a filter resets to page 1 so a stale offset doesn't hide rows.
  const setDate = useCallback((value: string) => {
    setDateState(value);
    setPage(1);
  }, []);
  const setSearch = useCallback((value: string) => {
    setSearchState(value);
    setPage(1);
  }, []);

  // Poll while a run is in-flight so the card converges on a terminal state
  // without a manual refresh. Stops once the latest run is terminal.
  useEffect(() => {
    if (sippRun?.status !== "running") return;
    const id = setInterval(() => {
      refreshStatus();
    }, 4000);
    return () => clearInterval(id);
  }, [sippRun, refreshStatus]);

  const runSync = useCallback(
    async (action: SyncAction, selectedDate?: string) => {
      setSyncing(true);
      setLockMessage(null);
      try {
        await syncSippSchedules(action === "date" ? selectedDate : undefined);
        refreshStatus();
        refreshSchedules();
      } catch (e) {
        if (e instanceof AdminApiError && e.status === 409) {
          const payload = (e.data ?? {}) as AdminSippSyncConflictResponse;
          const activeRunId = payload.active_run_id ?? null;
          setLockMessage(
            activeRunId
              ? `Sinkronisasi lain sedang berjalan (run #${activeRunId}). Coba lagi sebentar.`
              : "Sinkronisasi lain sedang berjalan. Coba lagi sebentar.",
          );
          // Surface the still-running run so the card reflects reality.
          refreshStatus();
        } else {
          // Non-lock errors: keep the card truthful; fetchStatus may show a failed run.
          refreshStatus();
        }
      } finally {
        setSyncing(false);
        setSyncDateOpen(false);
      }
    },
    [refreshStatus, refreshSchedules],
  );

  return {
    sippRun,
    stats,
    schedules,
    loading,
    page,
    totalPages,
    total,
    setPage,
    date,
    setDate,
    search,
    setSearch,
    syncing,
    lockMessage,
    syncDateOpen,
    setSyncDateOpen,
    syncDate,
    setSyncDate,
    runSync,
  };
}
