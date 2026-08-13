"use client";

import Link from "next/link";

import { GalleryCard } from "@/components/cms/gallery-card";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useAuth } from "@/hooks/use-auth";
import { useGalleryManager } from "@/hooks/use-gallery-manager";

export default function GalleryPage() {
  const { hasRole } = useAuth();
  const {
    items,
    loading,
    page,
    totalPages,
    total,
    statusFilter,
    applyStatusFilter,
    setPage,
    deleteTarget,
    setDeleteTarget,
    deleting,
    handleDelete,
  } = useGalleryManager();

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
          onClick={() => applyStatusFilter(null)}
        >
          Semua
        </Button>
        <Button
          variant={statusFilter === true ? "default" : "outline"}
          size="sm"
          onClick={() => applyStatusFilter(true)}
        >
          Aktif
        </Button>
        <Button
          variant={statusFilter === false ? "default" : "outline"}
          size="sm"
          onClick={() => applyStatusFilter(false)}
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
          {items.map((item) => (
            <GalleryCard
              key={item.id}
              item={item}
              onDelete={setDeleteTarget}
            />
          ))}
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
