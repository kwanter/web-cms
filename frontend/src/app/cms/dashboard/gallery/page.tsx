"use client";

import Image from "next/image";
import Link from "next/link";
import { useState, useEffect, useCallback } from "react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardFooter } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useAuth } from "@/hooks/use-auth";
import { adminList, softDeleteGalleryItem, forceDeleteGalleryItem, resolveAdminAssetUrl } from "@/lib/cms-admin-client";

import type { AdminGalleryItem, AdminPaginatedResponse } from "@/lib/cms-admin-types";

type MediaType = "image" | "video_upload" | "youtube_embed";

const MEDIA_TYPE_LABELS: Record<MediaType, string> = {
  image: "Gambar",
  video_upload: "Video",
  youtube_embed: "YouTube",
};

export default function GalleryPage() {
  const { hasRole } = useAuth();
  const [items, setItems] = useState<AdminGalleryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [statusFilter, setStatusFilter] = useState<boolean | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<AdminGalleryItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  const fetchItems = useCallback(async () => {
    setLoading(true);
    try {
      const params: Record<string, string | number | undefined> = { page };
      if (statusFilter !== null) params.is_active = statusFilter ? 1 : 0;

      const res = await adminList<AdminPaginatedResponse<AdminGalleryItem>>(
        "admin/gallery",
        params,
      );
      setItems(Array.isArray(res.data) ? res.data : []);
      if (res.meta) {
        setTotalPages(res.meta.last_page);
        setTotal(res.meta.total);
      }
    } catch {
      // Error handled by admin client (401 redirect)
    } finally {
      setLoading(false);
    }
  }, [page, statusFilter]);

  useEffect(() => {
    fetchItems();
  }, [fetchItems]);

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await softDeleteGalleryItem(deleteTarget.id);
      toast.success("Item dipindahkan ke Sampah");
      setDeleteTarget(null);
      fetchItems();
    } catch {
      // Error handled by admin client
    } finally {
      setDeleting(false);
    }
  };

  const handleForceDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await forceDeleteGalleryItem(deleteTarget.id);
      toast.success("Item dihapus permanen");
      setDeleteTarget(null);
      fetchItems();
    } catch {
      // Error handled by admin client
    } finally {
      setDeleting(false);
    }
  };

  const getThumbnailUrl = (item: AdminGalleryItem): string | null => {
    // Prefer url from MediaFile-backed item
    if (item.url) return item.url;
    const imagePath = item.thumbnail_path || item.file_path;
    if (imagePath) {
      return resolveAdminAssetUrl(imagePath);
    }
    if (item.media_type === "youtube_embed" && item.embed_url) {
      // Extract YouTube video ID and create thumbnail URL
      const videoId = extractYouTubeId(item.embed_url);
      if (videoId) {
        return `https://img.youtube.com/vi/${videoId}/mqdefault.jpg`;
      }
    }
    return null;
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Galeri</h1>
          <p className="text-sm text-muted-foreground">
            {total} item galeri total
          </p>
        </div>
        <Link href="/cms/dashboard/gallery/new-single">
          <Button>+ Tambah Item</Button>
        </Link>
        <Link href="/cms/dashboard/gallery/new">
          <Button variant="outline">+ Tambah Beberapa</Button>
        </Link>
      </div>

      {/* Filters */}
      <div className="flex items-center gap-2">
        <span className="text-sm text-muted-foreground">Status:</span>
        <Button
          variant={statusFilter === null ? "default" : "outline"}
          size="sm"
          onClick={() => {
            setStatusFilter(null);
            setPage(1);
          }}
        >
          Semua
        </Button>
        <Button
          variant={statusFilter === true ? "default" : "outline"}
          size="sm"
          onClick={() => {
            setStatusFilter(true);
            setPage(1);
          }}
        >
          Aktif
        </Button>
        <Button
          variant={statusFilter === false ? "default" : "outline"}
          size="sm"
          onClick={() => {
            setStatusFilter(false);
            setPage(1);
          }}
        >
          Nonaktif
        </Button>
      </div>

      {/* Gallery grid */}
      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <Card key={i} className="overflow-hidden">
              <div className="aspect-video bg-muted animate-pulse" />
              <CardContent className="pt-3">
                <div className="h-4 w-3/4 bg-muted animate-pulse rounded" />
                <div className="h-3 w-1/2 bg-muted animate-pulse rounded mt-2" />
              </CardContent>
            </Card>
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="border rounded-lg p-12 text-center">
          <svg
            className="mx-auto w-12 h-12 text-muted-foreground mb-4"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={1.5}
              d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z"
            />
          </svg>
          <p className="text-muted-foreground">Tidak ada item galeri ditemukan.</p>
          <Link href="/cms/dashboard/gallery/new-single" className="mt-4 inline-block">
            <Button variant="outline" size="sm">
              Tambah Item Pertama
            </Button>
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
          {items.map((item) => {
            const thumbnailUrl = getThumbnailUrl(item);

            return (
              <Card key={item.id} className="overflow-hidden group">
                <div className="aspect-video bg-muted relative overflow-hidden">
                  {thumbnailUrl ? (
                    item.media_type === "video_upload" ? (
                      <video
                        src={thumbnailUrl}
                        className="w-full h-full object-cover"
                        muted
                        playsInline
                        onMouseEnter={(e) => (e.currentTarget as HTMLVideoElement).play()}
                        onMouseLeave={(e) => {
                          const video = e.currentTarget as HTMLVideoElement;
                          video.pause();
                          video.currentTime = 0;
                        }}
                      />
                    ) : (
                      <Image
                        src={thumbnailUrl}
                        alt={item.title}
                        fill
                        className="object-cover transition-transform group-hover:scale-105"
                        sizes="(max-width: 640px) 100vw, (max-width: 768px) 50vw, (max-width: 1024px) 33vw, 25vw"
                      />
                    )
                  ) : (
                    <div className="w-full h-full flex items-center justify-center">
                      <svg
                        className="w-10 h-10 text-muted-foreground"
                        fill="none"
                        viewBox="0 0 24 24"
                        stroke="currentColor"
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth={1.5}
                          d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z"
                        />
                      </svg>
                    </div>
                  )}

                  {/* Overlay with actions */}
                  <div className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-2">
                    <Link href={`/cms/dashboard/gallery/${item.id}/edit`}>
                      <Button variant="secondary" size="sm">
                        Edit
                      </Button>
                    </Link>
                    <Button
                      variant="destructive"
                      size="sm"
                      onClick={() => setDeleteTarget(item)}
                    >
                      Hapus
                    </Button>
                  </div>

                  {/* Media type badge */}
                  <Badge
                    className="absolute top-2 left-2"
                    variant="secondary"
                  >
                    {MEDIA_TYPE_LABELS[item.media_type]}
                  </Badge>

                  {/* Status badge */}
                  {!item.is_active && (
                    <Badge
                      className="absolute top-2 right-2"
                      variant="destructive"
                    >
                      Nonaktif
                    </Badge>
                  )}
                </div>

                <CardFooter className="pt-3 pb-3">
                  <div className="w-full min-w-0">
                    <p className="font-medium truncate">{item.title}</p>
                    {item.description && (
                      <p className="text-xs text-muted-foreground truncate mt-0.5">
                        {item.description}
                      </p>
                    )}
                  </div>
                </CardFooter>
              </Card>
            );
          })}
        </div>
      )}

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between">
          <p className="text-sm text-muted-foreground">
            Halaman {page} dari {totalPages}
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

      {/* Delete confirmation dialog */}
      <Dialog
        open={!!deleteTarget}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Pindahkan ke Sampah</DialogTitle>
            <DialogDescription>
              Item akan dipindahkan ke Sampah selama 30 hari sebelum dihapus permanen.
              {deleteTarget?.title}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setDeleteTarget(null)}
              disabled={deleting}
            >
              Batal
            </Button>
            <Button
              variant="destructive"
              onClick={handleDelete}
              disabled={deleting}
            >
              {deleting ? "Memindahkan..." : "Pindahkan ke Sampah"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function extractYouTubeId(url: string): string | null {
  const patterns = [
    /(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/)([^&\n?#]+)/,
    /youtube\.com\/shorts\/([^&\n?#]+)/,
  ];

  for (const pattern of patterns) {
    const match = url.match(pattern);
    if (match && match[1]) {
      return match[1];
    }
  }

  return null;
}
