"use client";

import { Suspense, useState } from "react";

import { Pagination } from "@/components/cms/pagination";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import { usePaginatedList } from "@/hooks/use-paginated-list";
import { listAuditLogs } from "@/lib/cms-admin-client";

import type { AdminAuditLog } from "@/lib/cms-admin-types";

function actionBadgeVariant(action: string) {
  switch (action) {
    case "create": return "default" as const;
    case "update": return "secondary" as const;
    case "delete": return "destructive" as const;
    default: return "outline" as const;
  }
}

function actionLabel(action: string) {
  switch (action) {
    case "create": return "Buat";
    case "update": return "Ubah";
    case "delete": return "Hapus";
    default: return action;
  }
}

export default function AuditLogsPage() {
  return (
    <Suspense>
      <AuditLogsContent />
    </Suspense>
  );
}

function AuditLogsContent() {
  const [expandedId, setExpandedId] = useState<number | null>(null);

  const {
    data: logs,
    meta,
    loading,
    error,
    page,
    search,
    filters,
    setPage,
    setSearch,
    setFilter,
    setParams,
  } = usePaginatedList<AdminAuditLog>({
    fetcher: (params, signal) =>
      listAuditLogs(
        {
          page: params.page,
          search: params.search || undefined,
          action_type: params.action_type || undefined,
          from: params.from || undefined,
          to: params.to || undefined,
        },
        signal,
      ),
  });
  const actionFilter = filters.action_type ?? "all";
  const fromDate = filters.from ?? "";
  const toDate = filters.to ?? "";

  const resetFilters = () => {
    // One batched update from a single fresh URL snapshot — sequential
    // setFilter/setSearch calls each built from a stale snapshot, so only the
    // last survived and Reset never actually cleared the other filters.
    setParams({
      search: undefined,
      action_type: undefined,
      from: undefined,
      to: undefined,
      page: undefined,
    });
  };

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Log Audit</h1>
        <p className="text-sm text-muted-foreground">{logs.length} catatan aktivitas</p>
      </div>

      {error && (
        <div className="p-4 bg-destructive/10 text-destructive rounded-lg">
          Error: {error}
        </div>
      )}

      {/* Filters */}
      <div className="flex flex-wrap items-end gap-3">
        <div className="w-64">
          <Input
            placeholder="Cari aksi, modul, atau pengguna..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        <Select
          value={actionFilter}
          onValueChange={(v) => setFilter("action_type", v === "all" ? undefined : v)}
        >
          <SelectTrigger className="w-36">
            <SelectValue placeholder="Semua Aksi" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Semua Aksi</SelectItem>
            <SelectItem value="create">Buat</SelectItem>
            <SelectItem value="update">Ubah</SelectItem>
            <SelectItem value="delete">Hapus</SelectItem>
          </SelectContent>
        </Select>

        <div className="flex items-center gap-2">
          <Input
            type="date"
            value={fromDate}
            onChange={(e) => setFilter("from", e.target.value || undefined)}
            className="w-40"
          />
          <span className="text-sm text-muted-foreground">s/d</span>
          <Input
            type="date"
            value={toDate}
            onChange={(e) => setFilter("to", e.target.value || undefined)}
            className="w-40"
          />
        </div>

        <Button variant="ghost" size="sm" onClick={resetFilters}>
          Reset
        </Button>
      </div>

      {/* Table */}
      <div className="border rounded-lg">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Waktu</TableHead>
              <TableHead>Pengguna</TableHead>
              <TableHead>Aksi</TableHead>
              <TableHead>Modul</TableHead>
              <TableHead>Record ID</TableHead>
              <TableHead className="w-10"></TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              Array.from({ length: 5 }).map((_, i) => (
                <TableRow key={i}>
                  <TableCell colSpan={6} className="h-12 text-muted-foreground text-center">Memuat...</TableCell>
                </TableRow>
              ))
            ) : logs.length === 0 ? (
              <TableRow>
                <TableCell colSpan={6} className="h-24 text-center text-muted-foreground">
                  {error ? "Gagal memuat data" : "Tidak ada log audit ditemukan."}
                </TableCell>
              </TableRow>
            ) : (
              logs.map((log) => (
                <AuditLogRow
                  key={log.id}
                  log={log}
                  expandedId={expandedId}
                  onToggle={setExpandedId}
                />
              ))
            )}
          </TableBody>
        </Table>
      </div>

      <Pagination
        currentPage={page}
        totalPages={meta.last_page}
        onPageChange={setPage}
      />
    </div>
  );
}

function AuditLogRow({
  log,
  expandedId,
  onToggle,
}: {
  log: AdminAuditLog;
  expandedId: number | null;
  onToggle: (id: number | null) => void;
}) {
  return (
    <>
      <TableRow
        className="cursor-pointer hover:bg-muted/50"
        onClick={() => onToggle(expandedId === log.id ? null : log.id)}
      >
        <TableCell className="text-sm text-muted-foreground whitespace-nowrap">
          {new Date(log.created_at).toLocaleDateString("id-ID", {
            day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit",
          })}
        </TableCell>
        <TableCell className="text-sm">{log.user_name ?? "Sistem"}</TableCell>
        <TableCell>
          <Badge variant={actionBadgeVariant(log.action_type)}>
            {actionLabel(log.action_type)}
          </Badge>
        </TableCell>
        <TableCell className="text-sm">{log.module ?? "-"}</TableCell>
        <TableCell className="text-sm text-muted-foreground">{log.record_id ?? "-"}</TableCell>
        <TableCell className="text-sm text-muted-foreground">
          {expandedId === log.id ? "\u25B2" : "\u25BC"}
        </TableCell>
      </TableRow>
      {expandedId === log.id && (
        <TableRow>
          <TableCell colSpan={6} className="bg-muted/30 px-6 py-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
              {log.record_type && (
                <div>
                  <span className="font-medium text-muted-foreground">Tipe Record:</span>{" "}
                  {log.record_type.split("\\").pop()}
                </div>
              )}
              {log.ip_address && (
                <div>
                  <span className="font-medium text-muted-foreground">IP Address:</span>{" "}
                  {log.ip_address}
                </div>
              )}
              {log.user_agent && (
                <div className="md:col-span-2">
                  <span className="font-medium text-muted-foreground">User Agent:</span>{" "}
                  <span className="break-all">{log.user_agent}</span>
                </div>
              )}
              {log.changes_json && Object.keys(log.changes_json).length > 0 && (
                <div className="md:col-span-2">
                  <span className="font-medium text-muted-foreground">Perubahan:</span>
                  <pre className="mt-1 rounded bg-background p-3 text-xs overflow-x-auto">
                    {JSON.stringify(log.changes_json, null, 2)}
                  </pre>
                </div>
              )}
            </div>
          </TableCell>
        </TableRow>
      )}
    </>
  );
}
