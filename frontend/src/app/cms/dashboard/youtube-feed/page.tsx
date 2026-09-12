"use client";

import { Suspense, useState } from "react";

import { Pagination } from "@/components/cms/pagination";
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
import { useAdminResource } from "@/hooks/use-admin-resource";
import { usePaginatedList } from "@/hooks/use-paginated-list";
import { adminUpdateSettings } from "@/lib/cms-admin-client";
import {
  getYoutubeFeedStatus,
  listYoutubeItems,
  syncYoutubeFeed,
  type AdminYoutubeStatusResponse,
} from "@/lib/cms-admin-client";

import type { AdminIntegrationRun, AdminYoutubeItem } from "@/lib/cms-admin-types";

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

function SyncStatusCard({
  run,
  total,
  active,
  syncing,
  onSync,
}: {
  run: AdminIntegrationRun | null;
  total: number;
  active: number;
  syncing: boolean;
  onSync: () => void;
}) {
  const statusVariant =
    run?.status === "success"
      ? "default"
      : run?.status === "failed"
        ? "destructive"
        : run?.status === "partial"
          ? "secondary"
          : "outline";

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Status Sinkronisasi YouTube</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="flex items-center gap-3">
          <Badge variant={statusVariant}>{run?.status ?? "Belum pernah"}</Badge>
          <span className="text-sm text-muted-foreground">
            {active} aktif / {total} item tersimpan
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

export default function YoutubeFeedPage() {
  return (
    <Suspense>
      <YoutubeFeedContent />
    </Suspense>
  );
}

function YoutubeFeedContent() {
  const [syncing, setSyncing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);

  const { data: statusRes, refetch: refreshStatus } = useAdminResource<AdminYoutubeStatusResponse>(
    () => getYoutubeFeedStatus(),
    [],
  );
  const status = statusRes?.data ?? null;
  const total = statusRes?.stats.total ?? 0;
  const active = statusRes?.stats.active ?? 0;
  const savedUrl = statusRes?.feed_url ?? "";

  const [urlDraft, setUrlDraft] = useState<string | null>(null);
  const urlValue = urlDraft ?? savedUrl;
  const urlDirty = urlDraft !== null && urlDraft !== savedUrl;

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
  } = usePaginatedList<AdminYoutubeItem>({
    fetcher: (params, signal) =>
      listYoutubeItems(
        { page: params.page, search: params.search || undefined },
        signal,
      ),
  });

  const handleSync = async () => {
    setSyncing(true);
    setNotice(null);
    setSaveError(null);
    try {
      const res = await syncYoutubeFeed();
      setNotice(`Sinkronisasi selesai: ${res.synced_count} video dari feed.`);
      refreshStatus();
      refreshItems();
    } catch (e) {
      setSaveError(e instanceof Error ? e.message : "Sinkronisasi gagal.");
    } finally {
      setSyncing(false);
    }
  };

  const handleSaveAndSync = async () => {
    const url = urlValue.trim();
    if (!url) return;
    setSaving(true);
    setNotice(null);
    setSaveError(null);
    try {
      await adminUpdateSettings({ youtube_feed_url: url });
      const res = await syncYoutubeFeed();
      setNotice(
        `URL feed disimpan dan disinkronkan: ${res.synced_count} video. Video dari feed lama dinonaktifkan.`,
      );
      setUrlDraft(null);
      refreshStatus();
      refreshItems();
    } catch (e) {
      setSaveError(e instanceof Error ? e.message : "Gagal menyimpan URL feed.");
      refreshStatus();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">YouTube Feed</h1>
          <p className="text-sm text-muted-foreground">
            Kelola URL feed video YouTube untuk halaman depan
          </p>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">URL Feed</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <Input
            value={urlValue}
            onChange={(e) => setUrlDraft(e.target.value)}
            placeholder="https://www.youtube.com/feeds/videos.xml?channel_id=..."
            inputMode="url"
          />
          <p className="text-xs text-muted-foreground">
            Format: URL feed XML YouTube
            (https://www.youtube.com/feeds/videos.xml?channel_id=...)
          </p>
          {saveError && (
            <p className="text-sm text-destructive">{saveError}</p>
          )}
          {notice && <p className="text-sm text-emerald-700">{notice}</p>}
          <div className="flex gap-2">
            <Button onClick={handleSaveAndSync} disabled={saving || !urlDirty}>
              {saving ? "Menyimpan..." : "Simpan & Sinkronkan"}
            </Button>
            {urlDirty && (
              <Button variant="ghost" onClick={() => setUrlDraft(null)} disabled={saving}>
                Batalkan
              </Button>
            )}
          </div>
        </CardContent>
      </Card>

      <SyncStatusCard
        run={status}
        total={total}
        active={active}
        syncing={syncing}
        onSync={handleSync}
      />

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Daftar Video Tersinkron</CardTitle>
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
              Gagal memuat video: {error}
            </div>
          )}
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Sumber</TableHead>
                <TableHead>Judul</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Dipublikasikan</TableHead>
                <TableHead className="w-12">#</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={5} className="h-12 text-muted-foreground">
                    Memuat...
                  </TableCell>
                </TableRow>
              ) : items.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={5}
                    className="h-24 text-center text-muted-foreground"
                  >
                    Tidak ada video ditemukan. Jalankan sinkronisasi terlebih dahulu.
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
                        href={item.watch_url}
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
                    <TableCell>
                      <Badge variant={item.is_active ? "default" : "secondary"}>
                        {item.is_active ? "Aktif" : "Nonaktif"}
                      </Badge>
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
                        href={item.watch_url}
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
