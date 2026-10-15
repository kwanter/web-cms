"use client";

import { useCallback, useEffect, useState } from "react";

import { useAdminResource } from "@/hooks/use-admin-resource";
import { usePaginatedList } from "@/hooks/use-paginated-list";
import {
  AdminApiError,
  getSippScheduleStatus,
  listSippSchedules,
  pingSippServer,
  syncSippSchedules,
} from "@/lib/cms-admin-client";
import { toTodayIso, type SyncAction } from "@/lib/sipp-utils";

import type {
  AdminIntegrationRun,
  AdminSippPingResponse,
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
  setPage: (page: number) => void;
  date: string;
  setDate: (value: string) => void;
  search: string;
  setSearch: (value: string) => void;
  syncing: boolean;
  lockMessage: string | null;
  syncDateOpen: boolean;
  setSyncDateOpen: (open: boolean) => void;
  syncDate: string;
  setSyncDate: (value: string) => void;
  runSync: (action: SyncAction, selectedDate?: string) => Promise<void>;
  pinging: boolean;
  pingResult: AdminSippPingResponse | null;
  runPing: () => Promise<void>;
}

export function useSippSchedules(): UseSippSchedulesResult {
  const [syncing, setSyncing] = useState(false);
  const [syncDateOpen, setSyncDateOpen] = useState(false);
  const [syncDate, setSyncDate] = useState(toTodayIso);
  const [lockMessage, setLockMessage] = useState<string | null>(null);
  const [pinging, setPinging] = useState(false);
  const [pingResult, setPingResult] = useState<AdminSippPingResponse | null>(null);

  const { data: statusRes, refetch: refreshStatus } =
    useAdminResource<AdminSippStatusResponse>(() => getSippScheduleStatus(), []);
  const sippRun = statusRes?.data ?? null;
  const stats = statusRes?.stats ?? { total: 0, active: 0 };

  const {
    data: schedules,
    meta,
    loading,
    refetch: refreshSchedules,
    page,
    search,
    filters,
    setPage,
    setSearch,
    setFilter,
  } = usePaginatedList<AdminSippSchedule>({
    fetcher: (params, signal) =>
      listSippSchedules(
        { page: params.page, search: params.search, date: params.date },
        signal,
      ),
  });
  const date = filters.date ?? "";

  const setDate = useCallback(
    (value: string) => setFilter("date", value || undefined),
    [setFilter],
  );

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

  const runPing = useCallback(async () => {
    setPinging(true);
    setPingResult(null);
    try {
      setPingResult(await pingSippServer());
    } catch {
      setPingResult({
        reachable: false,
        host: "",
        resolved_ips: [],
        private_ip: false,
        http_status: null,
        key: { configured: true, sent: true, valid: null },
        message: "Gagal menjalankan pengecekan jangkauan.",
      });
    } finally {
      setPinging(false);
    }
  }, []);

  return {
    sippRun,
    stats,
    schedules,
    loading,
    page,
    totalPages: meta.last_page,
    total: meta.total,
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
    pinging,
    pingResult,
    runPing,
  };
}
