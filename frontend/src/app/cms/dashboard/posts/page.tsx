"use client";

import {
  Copy,
  FileText,
  MoreHorizontal,
  PenLine,
  Plus,
  RotateCcw,
  Search,
  Trash2,
} from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";

import { AdminListShell } from "@/components/cms/admin-list-shell";
import { Pagination } from "@/components/cms/pagination";
import { ResourceDeleteDialog } from "@/components/cms/resource-delete-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { TableCell, TableHead, TableRow } from "@/components/ui/table";
import { useAuth } from "@/hooks/use-auth";
import { usePaginatedList } from "@/hooks/use-paginated-list";
import { useResourceActions } from "@/hooks/use-resource-actions";
import { adminList } from "@/lib/cms-admin-client";

import type { AdminPaginatedResponse, AdminPost } from "@/lib/cms-admin-types";

const STATUS_VARIANT: Record<string, "default" | "secondary" | "outline"> = {
  published: "default",
  draft: "secondary",
  scheduled: "outline",
};

const STATUS_LABEL: Record<string, string> = {
  published: "Diterbitkan",
  draft: "Draf",
  scheduled: "Dijadwalkan",
};

export default function PostsPage() {
  return (
    <Suspense>
      <PostsContent />
    </Suspense>
  );
}

function PostsContent() {
  const { hasRole } = useAuth();
  const canRestore = hasRole("admin_it");

  const {
    data: posts,
    meta,
    loading,
    error,
    refetch,
    page,
    search,
    filters,
    setPage,
    setSearch,
    setParams,
  } = usePaginatedList<AdminPost>({
    fetcher: (params, signal) =>
      adminList<AdminPaginatedResponse<AdminPost>>("admin/posts", {
        page: params.page,
        search: params.search || undefined,
        status: params.status || undefined,
        trashed: params.trashed || undefined,
      }, signal),
  });

  const actions = useResourceActions<AdminPost>({ basePath: "admin/posts", refetch });
  const statusFilter = filters.status ?? "";
  const isTrash = filters.trashed === "1";
  const total = meta.total;
  // Trash mode has its own empty reason — new posts never appear there.
  const emptyHint =
    search || statusFilter
      ? "Coba ubah filter pencarian"
      : isTrash
        ? "Berita yang dihapus akan muncul di sini"
        : "Tulis berita baru untuk memulai";

  const publishedCount = meta.counts?.published;
  const draftCount = meta.counts?.draft;
  const scheduledCount = meta.counts?.scheduled;

  return (
    <AdminListShell
      title="Berita"
      countLabel={`${total} berita total`}
      createHref="/cms/dashboard/posts/new"
      createLabel="Tulis Berita"
      createIcon={Plus}
      stats={
        !loading && !isTrash && total > 0 && meta.counts && (
          <div className="flex gap-2 flex-wrap">
            {[
              { label: "Diterbitkan", count: publishedCount ?? 0, variant: "default" as const },
              { label: "Draf", count: draftCount ?? 0, variant: "secondary" as const },
              { label: "Dijadwalkan", count: scheduledCount ?? 0, variant: "outline" as const },
            ].map(({ label, count, variant }) => (
              <Badge key={label} variant={variant} className="text-sm px-3 py-1">
                {count} {label}
              </Badge>
            ))}
          </div>
        )
      }
      filters={
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
          <div className="relative w-full sm:max-w-xs">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Cari judul..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
              }}
              className="pl-9"
            />
          </div>
          <div className="flex gap-1 flex-wrap">
            {["", "draft", "published", "scheduled"].map((s) => (
              <Button
                key={s}
                variant={!isTrash && statusFilter === s ? "default" : "outline"}
                size="sm"
                onClick={() => setParams({ trashed: undefined, status: s || undefined, page: undefined })}
              >
                {s ? STATUS_LABEL[s] : "Semua"}
              </Button>
            ))}
            <Button
              variant={isTrash ? "default" : "outline"}
              size="sm"
              onClick={() => setParams({ trashed: isTrash ? undefined : "1", status: undefined, page: undefined })}
            >
              <Trash2 className="mr-2 h-4 w-4" />
              Sampah
            </Button>
          </div>
        </div>
      }
      error={
        // The dialog renders its own failure; the banner sits behind the modal.
        actions.deleteTarget
          ? null
          : actions.error
            ? `Gagal memproses aksi: ${actions.error}`
            : error
              ? `Gagal memuat berita: ${error}`
              : null
      }
      loading={loading}
      isEmpty={posts.length === 0}
      emptyTitle="Tidak ada berita ditemukan"
      emptyHint={emptyHint}
      emptyIcon={FileText}
      columns={5}
      tableHead={
        <TableRow>
          <TableHead className="w-[40%]">Judul</TableHead>
          <TableHead>Status</TableHead>
          <TableHead>Kategori</TableHead>
          <TableHead>Dibuat</TableHead>
          <TableHead className="w-12" />
        </TableRow>
      }
      rows={posts.map((post) => (
        <TableRow key={post.id} className="hover:bg-muted/50 transition-colors">
          <TableCell>
            {isTrash ? (
              <span className="font-medium">{post.title}</span>
            ) : (
              <Link href={`/cms/dashboard/posts/${post.id}/edit`} className="font-medium hover:underline">
                {post.title}
              </Link>
            )}
            {post.excerpt && (
              <p className="text-xs text-muted-foreground mt-0.5 line-clamp-1">{post.excerpt}</p>
            )}
          </TableCell>
          <TableCell>
            <Badge variant={STATUS_VARIANT[post.status] ?? "secondary"}>{STATUS_LABEL[post.status] ?? post.status}</Badge>
          </TableCell>
          <TableCell className="text-sm text-muted-foreground">{post.type_category ?? "—"}</TableCell>
          <TableCell className="text-sm text-muted-foreground">
            {new Date((isTrash ? post.deleted_at : post.created_at) ?? "").toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" })}
          </TableCell>
          <TableCell>
            {isTrash ? (
              canRestore ? (
                <Button size="sm" variant="outline" disabled={actions.restoringIds.has(post.id)} onClick={() => actions.restore(post)}>
                  <RotateCcw className="mr-2 h-4 w-4" />
                  {actions.restoringIds.has(post.id) ? "Memulihkan..." : "Pulihkan"}
                </Button>
              ) : (
                <span className="text-xs text-muted-foreground">—</span>
              )
            ) : (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="ghost" size="icon" className="h-8 w-8">
                    <MoreHorizontal className="h-4 w-4" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem asChild>
                    <Link href={`/cms/dashboard/posts/${post.id}/edit`}><PenLine className="mr-2 h-4 w-4" />Edit</Link>
                  </DropdownMenuItem>
                  <DropdownMenuItem disabled={actions.duplicatingIds.has(post.id)} onClick={() => actions.duplicate(post)}>
                    <Copy className="mr-2 h-4 w-4" />{actions.duplicatingIds.has(post.id) ? "Menyalin..." : "Duplikat"}
                  </DropdownMenuItem>
                  <DropdownMenuItem className="text-destructive focus:text-destructive" onClick={() => actions.requestDelete(post)}>
                    <Trash2 className="mr-2 h-4 w-4" />Hapus
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            )}
          </TableCell>
        </TableRow>
      ))}
      cards={posts.map((post) => (
        <Card key={post.id} className="p-4 hover:bg-muted/30 transition-colors">
          <div className="flex items-start justify-between gap-2">
            {isTrash ? (
              <div className="flex-1 min-w-0">
                <p className="font-medium truncate">{post.title}</p>
                {post.excerpt && <p className="text-xs text-muted-foreground mt-0.5 line-clamp-1">{post.excerpt}</p>}
                <p className="text-xs text-muted-foreground mt-1">{post.type_category ?? "—"} · {new Date((post.deleted_at ?? post.created_at) ?? "").toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" })}</p>
              </div>
            ) : (
              <Link href={`/cms/dashboard/posts/${post.id}/edit`} className="flex-1 min-w-0">
                <p className="font-medium truncate">{post.title}</p>
                {post.excerpt && <p className="text-xs text-muted-foreground mt-0.5 line-clamp-1">{post.excerpt}</p>}
                <p className="text-xs text-muted-foreground mt-1">{post.type_category ?? "—"} · {new Date(post.created_at ?? "").toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" })}</p>
              </Link>
            )}
            <div className="flex items-center gap-2 shrink-0">
              <Badge variant={STATUS_VARIANT[post.status] ?? "secondary"} className="text-xs">{STATUS_LABEL[post.status] ?? post.status}</Badge>
              {isTrash ? (
                canRestore ? (
                  <Button size="sm" variant="outline" disabled={actions.restoringIds.has(post.id)} onClick={() => actions.restore(post)}>
                    <RotateCcw className="mr-2 h-4 w-4" />
                    {actions.restoringIds.has(post.id) ? "Memulihkan..." : "Pulihkan"}
                  </Button>
                ) : null
              ) : (
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="ghost" size="icon" className="h-7 w-7"><MoreHorizontal className="h-4 w-4" /></Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem asChild>
                      <Link href={`/cms/dashboard/posts/${post.id}/edit`}><PenLine className="mr-2 h-4 w-4" />Edit</Link>
                    </DropdownMenuItem>
                    <DropdownMenuItem disabled={actions.duplicatingIds.has(post.id)} onClick={() => actions.duplicate(post)}>
                      <Copy className="mr-2 h-4 w-4" />{actions.duplicatingIds.has(post.id) ? "Menyalin..." : "Duplikat"}
                    </DropdownMenuItem>
                    <DropdownMenuItem className="text-destructive focus:text-destructive" onClick={() => actions.requestDelete(post)}>
                      <Trash2 className="mr-2 h-4 w-4" />Hapus
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              )}
            </div>
          </div>
        </Card>
      ))}
      pagination={
        <Pagination
          currentPage={page}
          totalPages={meta.last_page}
          onPageChange={setPage}
        />
      }
      overlay={
        <ResourceDeleteDialog
          open={!!actions.deleteTarget}
          title="Hapus Berita"
          description={<>Apakah Anda yakin ingin menghapus &ldquo;{actions.deleteTarget?.title}&rdquo;? Konten dipindahkan ke Sampah dan dapat dipulihkan oleh Admin IT.</>}
          deleting={actions.deleting}
          error={actions.error}
          onCancel={actions.cancelDelete}
          onConfirm={actions.confirmDelete}
        />
      }
    />
  );
}
