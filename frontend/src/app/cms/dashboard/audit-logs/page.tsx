"use client";

import { useState, useEffect, useCallback } from "react";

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
import { adminList } from "@/lib/cms-admin-client";

import type { AdminAuditLog, AdminPaginatedResponse } from "@/lib/cms-admin-types";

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
  const [logs, setLogs] = useState<AdminAuditLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [search, setSearch] = useState("");
  const [actionFilter, setActionFilter] = useState<string>("all");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [expandedId, setExpandedId] = useState<number | null>(null);

  const fetchLogs = useCallback(async () => {
    setLoading(true);
    try {
      const params: Record<string, string | number | undefined> = { page };
      if (search) params.search = search;
      if (actionFilter && actionFilter !== "all") params.action_type = actionFilter;
      if (fromDate) params.from = fromDate;
      if (toDate) params.to = toDate;

      const res = await adminList<AdminPaginatedResponse<AdminAuditLog>>("admin/audit-logs", params);
      setLogs(Array.isArray(res.data) ? res.data : []);
      if (res.meta) {
        setTotalPages(res.meta.last_page);
        setTotal(res.meta.total);
      }
    } catch {
      /* handled */
    } finally {
      setLoading(false);
    }
  }, [page, search, actionFilter, fromDate, toDate]);

  useEffect(() => { fetchLogs(); }, [fetchLogs]);

  const resetFilters = () => {
    setSearch("");
    setActionFilter("all");
    setFromDate("");
    setToDate("");
    setPage(1);
  };

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Log Audit</h1>
        <p className="text-sm text-muted-foreground">{total} catatan aktivitas</p>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-end gap-3">
        <div className="w-64">
          <Input
            placeholder="Cari aksi, modul, atau pengguna..."
            value={search}
            onChange={(e) => { setSearch(e.target.value); setPage(1); }}
          />
        </div>

        <Select
          value={actionFilter}
          onValueChange={(v) => { setActionFilter(v); setPage(1); }}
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
            onChange={(e) => { setFromDate(e.target.value); setPage(1); }}
            className="w-40"
          />
          <span className="text-sm text-muted-foreground">s/d</span>
          <Input
            type="date"
            value={toDate}
            onChange={(e) => { setToDate(e.target.value); setPage(1); }}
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
              Array.from({ length: 10 }).map((_, i) => (
                <TableRow key={i}>
                  <TableCell colSpan={6} className="h-12 text-muted-foreground">Memuat...</TableCell>
                </TableRow>
              ))
            ) : logs.length === 0 ? (
              <TableRow>
                <TableCell colSpan={6} className="h-24 text-center text-muted-foreground">
                  Tidak ada log audit ditemukan.
                </TableCell>
              </TableRow>
            ) : (
              logs.map((log) => (
                <>
                  <TableRow
                    key={log.id}
                    className="cursor-pointer hover:bg-muted/50"
                    onClick={() => setExpandedId(expandedId === log.id ? null : log.id)}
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
                    <TableRow key={`${log.id}-detail`}>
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
              ))
            )}
          </TableBody>
        </Table>
      </div>

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between">
          <p className="text-sm text-muted-foreground">Halaman {page} dari {totalPages}</p>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))}>Sebelumnya</Button>
            <Button variant="outline" size="sm" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)}>Berikutnya</Button>
          </div>
        </div>
      )}
    </div>
  );
}
