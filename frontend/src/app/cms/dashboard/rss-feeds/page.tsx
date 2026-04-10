"use client";

import { useCallback, useEffect, useState } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  getRssStatus,
  syncRssFeeds,
} from "@/lib/cms-admin-client";

import type { AdminIntegrationRun } from "@/lib/cms-admin-types";

function formatDateTime(dt: string | null | undefined): string {
  if (!dt) return "-";
  const d = new Date(dt);
  return d.toLocaleString("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

type RssItemRow = {
  id: number;
  source_name: string;
  title: string;
  link_url: string;
  summary: string | null;
  published_at: string | null;
};

function SyncStatusCard({
  run,
  total,
  syncing,
  onSync,
}: {
  run: AdminIntegrationRun | null;
  total: number;
  syncing: boolean;
  onSync: () => void;
}) {
  const statusVariant =
    run?.status === "success"
      ? "default"
      : run?.status === "failed"
        ? "destructive"
        : "secondary";

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Status Sinkronisasi RSS</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="flex items-center gap-3">
          <Badge variant={statusVariant}>
            {run?.status ?? "Belum pernah"}
          </Badge>
          <span className="text-sm text-muted-foreground">
            {total} item tersimpan
          </span>
        </div>
        {run?.error_message && (
          <p className="text-sm text-destructive">{run.error_message}</p>
        )}
        {run?.finished_at && (
          <p className="text-xs text-muted-foreground">
            Terakhir: {formatDateTime(run.finished_at)}
          </p>
        )}
        <Button onClick={onSync} disabled={syncing}>
          {syncing ? "Menyinkronkan..." : "Sinkronisasi Sekarang"}
        </Button>
      </CardContent>
    </Card>
  );
}

export default function RssFeedsPage() {
  const [status, setStatus] = useState<AdminIntegrationRun | null>(null);
  const [total, setTotal] = useState(0);
  const [items, setItems] = useState<RssItemRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalItems, setTotalItems] = useState(0);
  const [search, setSearch] = useState("");

  const fetchStatus = useCallback(async () => {
    try {
      const res = await getRssStatus();
      setStatus(res.data);
      setTotal(res.stats.total);
    } catch {
      /* non-blocking */
    }
  }, []);

  const fetchItems = useCallback(async () => {
    setLoading(true);
    try {
      const baseUrl =
        process.env.NEXT_PUBLIC_BACKEND_API_BASE_URL?.replace(/\/+$/, "") ??
        "http://localhost:8000/api/v1";
      const params: Record<string, string> = { page: String(page) };
      if (search) params.search = search;
      const query = new URLSearchParams(params).toString();
      const res = await fetch(`${baseUrl}/admin/rss-feeds?${query}`, {
        credentials: "include",
      });
      const data = await res.json();
      setItems(Array.isArray(data.data) ? data.data : []);
      setTotalPages(data.meta?.last_page ?? 1);
      setTotalItems(data.meta?.total ?? 0);
    } catch {
      /* handled */
    } finally {
      setLoading(false);
    }
  }, [page, search]);

  useEffect(() => {
    void fetchStatus();
  }, [fetchStatus]);

  useEffect(() => {
    void fetchItems();
  }, [fetchItems]);

  const handleSync = async () => {
    setSyncing(true);
    try {
      await syncRssFeeds();
      await fetchStatus();
      await fetchItems();
    } catch (e) {
      console.error(e);
    } finally {
      setSyncing(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">RSS Feed</h1>
          <p className="text-sm text-muted-foreground">
            Feed dari MA dan Badilum
          </p>
        </div>
      </div>

      <SyncStatusCard run={status} total={total} syncing={syncing} onSync={handleSync} />

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Daftar Item RSS</CardTitle>
          <div className="flex gap-2 mt-2">
            <Input
              placeholder="Cari judul atau sumber..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              className="max-w-xs"
            />
          </div>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Sumber</TableHead>
                <TableHead>Judul</TableHead>
                <TableHead>Dipublikasikan</TableHead>
                <TableHead className="w-12">#</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={4} className="h-12 text-muted-foreground">
                    Memuat...
                  </TableCell>
                </TableRow>
              ) : items.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={4}
                    className="h-24 text-center text-muted-foreground"
                  >
                    Tidak ada item ditemukan.
                  </TableCell>
                </TableRow>
              ) : (
                items.map((item) => (
                  <TableRow key={item.id}>
                    <TableCell className="text-sm text-muted-foreground">
                      {item.source_name}
                    </TableCell>
                    <TableCell>
                      <a
                        href={item.link_url}
                        target="_blank"
                        rel="noreferrer"
                        className="hover:underline font-medium"
                      >
                        {item.title}
                      </a>
                      {item.summary && (
                        <p className="text-xs text-muted-foreground line-clamp-1 mt-0.5">
                          {item.summary}
                        </p>
                      )}
                    </TableCell>
                    <TableCell className="text-sm text-muted-foreground">
                      {item.published_at
                        ? new Date(item.published_at).toLocaleDateString("id-ID", {
                            day: "numeric",
                            month: "short",
                            year: "numeric",
                          })
                        : "-"}
                    </TableCell>
                    <TableCell>
                      <a
                        href={item.link_url}
                        target="_blank"
                        rel="noreferrer"
                        className="text-sm text-blue-600 hover:underline"
                      >
                        →
                      </a>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>

          {totalPages > 1 && (
            <div className="flex items-center justify-between mt-4">
              <p className="text-sm text-muted-foreground">
                Halaman {page} dari {totalPages} ({totalItems} item)
              </p>
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  Sebelumnya
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Berikutnya
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
