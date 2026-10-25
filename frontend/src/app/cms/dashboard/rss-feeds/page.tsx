"use client";

import { Suspense, useState } from "react";

import { Pagination } from "@/components/cms/pagination";
import { RssSourceSettings } from "@/components/cms/rss-source-settings";
import { SyncStatusCard } from "@/components/cms/sync-status-card";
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
import { useAdminResource } from "@/hooks/use-admin-resource";
import { usePaginatedList } from "@/hooks/use-paginated-list";
import {
  getRssStatus,
  listRssItems,
  syncRssFeeds,
  type AdminRssStatusResponse,
} from "@/lib/cms-admin-client";

import type { AdminRssItem } from "@/lib/cms-admin-types";

export default function RssFeedsPage() {
  return (
    <Suspense>
      <RssFeedsContent />
    </Suspense>
  );
}

function RssFeedsContent() {
  const [syncing, setSyncing] = useState(false);

  const { data: statusRes, refetch: refreshStatus } = useAdminResource<AdminRssStatusResponse>(
    () => getRssStatus(),
    [],
  );
  const status = statusRes?.data ?? null;
  const total = statusRes?.stats.total ?? 0;

  const {
    data: items,
    meta,
    loading,
    error,
    refetch: refreshItems,
    page,
    search,
    setPage,
    setSearch,
  } = usePaginatedList<AdminRssItem>({
    fetcher: (params, signal) =>
      listRssItems(
        { page: params.page, search: params.search || undefined },
        signal,
      ),
  });

  const handleSync = async () => {
    setSyncing(true);
    try {
      await syncRssFeeds();
      refreshStatus();
      refreshItems();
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
            Berita dan pengumuman MA, Badilum, serta Pengadilan Tinggi
          </p>
        </div>
      </div>

      <RssSourceSettings />

      <SyncStatusCard
        run={status}
        title="Status Sinkronisasi RSS"
        summary={`${total} item tersimpan`}
        syncing={syncing}
        onSync={handleSync}
      />

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Daftar Item RSS</CardTitle>
          <div className="flex gap-2 mt-2">
            <Input
              placeholder="Cari judul atau sumber..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
              }}
              className="max-w-xs"
            />
          </div>
        </CardHeader>
        <CardContent>
          {error && (
            <div className="p-4 bg-destructive/10 text-destructive rounded-lg mb-4">
              Gagal memuat item RSS: {error}
            </div>
          )}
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

          <Pagination
            currentPage={page}
            totalPages={meta.last_page}
            onPageChange={setPage}
            statusText={`(${meta.total} item)`}
          />
        </CardContent>
      </Card>
    </div>
  );
}
