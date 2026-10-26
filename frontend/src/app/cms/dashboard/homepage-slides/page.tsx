"use client";

import Link from "next/link";
import { Suspense, useState } from "react";

import HomepageSliderSettings from "@/components/cms/homepage-slider-settings";
import { Pagination } from "@/components/cms/pagination";
import { ResourceDeleteDialog } from "@/components/cms/resource-delete-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { usePaginatedList } from "@/hooks/use-paginated-list";
import { useResourceActions } from "@/hooks/use-resource-actions";
import { adminList, resolveAdminAssetUrl } from "@/lib/cms-admin-client";

import type { AdminHomepageSlide, AdminPaginatedResponse } from "@/lib/cms-admin-types";

export default function HomepageSlidesPage() {
  return (
    <Suspense>
      <HomepageSlidesContent />
    </Suspense>
  );
}

function HomepageSlidesContent() {
  const { data: slides, meta, loading, error, refetch, page, setPage } =
    usePaginatedList<AdminHomepageSlide>({
      fetcher: (params, signal) =>
        adminList<AdminPaginatedResponse<AdminHomepageSlide>>(
          "admin/homepage-slides",
          {
            page: params.page,
          },
          signal,
        ),
    });

  const actions = useResourceActions<AdminHomepageSlide>({
    basePath: "admin/homepage-slides",
    refetch,
  });

  // confirmDelete deliberately swallows rejections, so failure is tracked
  // from the hook's own signals: on
  // success it clears deleteTarget before the delete flight ends, so a target
  // that survives the ended flight means the deletion failed. Detecting the
  // flight transition with previous-value state during render follows the
  // documented "adjusting state on prop change" pattern.
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [prevDeleting, setPrevDeleting] = useState(false);
  if (prevDeleting !== actions.deleting) {
    setPrevDeleting(actions.deleting);
    if (prevDeleting && !actions.deleting && actions.deleteTarget) {
      setDeleteError("Gagal menghapus slide. Coba lagi.");
    }
    if (actions.deleting) setDeleteError(null);
  }

  function requestDelete(slide: AdminHomepageSlide) {
    setDeleteError(null);
    actions.requestDelete(slide);
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Slider Beranda</h1>
          <p className="text-sm text-muted-foreground">
            {meta.total} slide total
          </p>
        </div>
        <Button asChild className="min-h-11">
          <Link href="/cms/dashboard/homepage-slides/new">Tambah Slide</Link>
        </Button>
      </div>

      <HomepageSliderSettings />

      {error && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-destructive/10 p-4 text-[var(--brand-deep)]"
        >
          <span>Gagal memuat slide: {error}</span>
          <Button
            type="button"
            variant="outline"
            className="min-h-11"
            onClick={refetch}
          >
            Coba lagi
          </Button>
        </div>
      )}

      <div className="overflow-x-auto rounded-lg border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-24">Gambar</TableHead>
              <TableHead>Judul</TableHead>
              <TableHead>Urutan</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="w-36">Aksi</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              <TableRow>
                <TableCell colSpan={5} className="h-16 text-muted-foreground">
                  <span role="status">Memuat slide...</span>
                </TableCell>
              </TableRow>
            ) : slides.length === 0 && !error ? (
              <TableRow>
                <TableCell
                  colSpan={5}
                  className="h-24 text-center text-muted-foreground"
                >
                  Tidak ada slide ditemukan.
                </TableCell>
              </TableRow>
            ) : slides.length === 0 ? null : (
              slides.map((slide) => {
                const imageSrc = resolveAdminAssetUrl(slide.image_url);
                return (
                  <TableRow key={slide.id}>
                    <TableCell>
                      {imageSrc ? (
                        <img
                          src={imageSrc}
                          alt={slide.image_alt}
                          loading="lazy"
                          className="size-14 rounded-md border object-cover"
                        />
                      ) : (
                        <span className="text-xs text-muted-foreground">
                          Gambar tidak tersedia
                        </span>
                      )}
                    </TableCell>
                    <TableCell className="min-w-0 max-w-xs">
                      <span className="break-words font-medium">{slide.title}</span>
                    </TableCell>
                    <TableCell>{slide.sort_order}</TableCell>
                    <TableCell>
                      <Badge variant={slide.is_active ? "default" : "secondary"}>
                        {slide.is_active ? "Aktif" : "Nonaktif"}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-2">
                        <Button asChild variant="outline" size="sm" className="min-h-11">
                          <Link
                            href={`/cms/dashboard/homepage-slides/${slide.id}/edit`}
                            aria-label={`Edit ${slide.title}`}
                          >
                            Edit
                          </Link>
                        </Button>
                        <Button
                          type="button"
                          variant="destructive"
                          size="sm"
                          className="min-h-11"
                          aria-label={`Hapus ${slide.title}`}
                          onClick={() => requestDelete(slide)}
                        >
                          Hapus
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>
      </div>

      {/* Scoped 44px touch targets for the shared pagination controls; the
          shared helper stays untouched. */}
      <div className="[&_button]:min-h-11">
        <Pagination
          currentPage={page}
          totalPages={meta.last_page}
          onPageChange={setPage}
        />
      </div>

      <ResourceDeleteDialog
        open={!!actions.deleteTarget}
        title="Hapus Slide"
        description={
          <span className="[[role=dialog]:has(&)_button]:min-h-11 [[role=dialog]:has(&)_button]:min-w-11">
            Hapus slide &ldquo;{actions.deleteTarget?.title}&rdquo;? Slide
            tidak akan tampil lagi di slider, tetapi gambar atau berkas
            medianya tetap tersimpan di Media Library.
            {deleteError && (
              <span role="alert" className="mt-2 block text-[var(--brand-deep)]">
                {deleteError}
              </span>
            )}
          </span>
        }
        deleting={actions.deleting}
        onCancel={actions.cancelDelete}
        onConfirm={actions.confirmDelete}
      />
    </div>
  );
}
