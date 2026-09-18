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
import { Suspense, useState } from "react";

import { Pagination } from "@/components/cms/pagination";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useAuth } from "@/hooks/use-auth";
import { usePaginatedList } from "@/hooks/use-paginated-list";
import { adminList, adminDelete, adminDuplicate, adminRestore } from "@/lib/cms-admin-client";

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
  const [deleteTarget, setDeleteTarget] = useState<AdminPost | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [duplicatingId, setDuplicatingId] = useState<number | null>(null);
  const [restoringId, setRestoringId] = useState<number | null>(null);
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
  const statusFilter = filters.status ?? "";
  const isTrash = filters.trashed === "1";
  const total = meta.total;

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await adminDelete("admin/posts", deleteTarget.id);
      setDeleteTarget(null);
      refetch();
    } catch {
      // Error handled by admin client
    } finally {
      setDeleting(false);
    }
  };

  const handleDuplicate = async (id: number) => {
    setDuplicatingId(id);
    try {
      await adminDuplicate("admin/posts", id);
      refetch();
    } catch {
      // Error handled by admin client
    } finally {
      setDuplicatingId(null);
    }
  };

  const handleRestore = async (id: number) => {
    setRestoringId(id);
    try {
      await adminRestore("admin/posts", id);
      refetch();
    } catch {
      // Error handled by admin client
    } finally {
      setRestoringId(null);
    }
  };

  const publishedCount = meta.counts?.published;
  const draftCount = meta.counts?.draft;
  const scheduledCount = meta.counts?.scheduled;

  return (
    <div className="space-y-4">
      {/* Header + Create */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Berita</h1>
          <p className="text-sm text-muted-foreground">
            {total} berita total
          </p>
        </div>
        <Link href="/cms/dashboard/posts/new">
          <Button>
            <Plus className="mr-2 h-4 w-4" />
            Tulis Berita
          </Button>
        </Link>
      </div>

      {/* Stats Strip */}
      {!loading && !isTrash && total > 0 && meta.counts && (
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
      )}

      {/* Filters */}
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

      {error && (
        <div className="p-4 bg-destructive/10 text-destructive rounded-lg">
          Gagal memuat berita: {error}
        </div>
      )}

      {/* Desktop table — hidden on mobile */}
      <div className="hidden md:block border rounded-lg">
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-[40%]">Judul</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Kategori</TableHead>
                <TableHead>Dibuat</TableHead>
                <TableHead className="w-12" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                Array.from({ length: 5 }).map((_, i) => (
                  <TableRow key={i}>
                    <TableCell>
                      <Skeleton className="h-4 w-48" />
                      <Skeleton className="mt-1 h-3 w-32" />
                    </TableCell>
                    <TableCell>
                      <Skeleton className="h-5 w-20 rounded-full" />
                    </TableCell>
                    <TableCell>
                      <Skeleton className="h-4 w-24" />
                    </TableCell>
                    <TableCell>
                      <Skeleton className="h-4 w-24" />
                    </TableCell>
                    <TableCell>
                      <Skeleton className="h-8 w-8 rounded" />
                    </TableCell>
                  </TableRow>
                ))
              ) : posts.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={5}>
                    <div className="flex flex-col items-center justify-center py-12 gap-3 text-muted-foreground">
                      <FileText className="h-10 w-10 opacity-30" />
                      <div className="text-center">
                        <p className="font-medium">Tidak ada berita ditemukan</p>
                        <p className="text-sm">
                          {search || statusFilter ? "Coba ubah filter pencarian" : "Tulis berita baru untuk memulai"}
                        </p>
                      </div>
                    </div>
                  </TableCell>
                </TableRow>
              ) : (
                posts.map((post) => (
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
                          <Button size="sm" variant="outline" disabled={restoringId === post.id} onClick={() => handleRestore(post.id)}>
                            <RotateCcw className="mr-2 h-4 w-4" />
                            {restoringId === post.id ? "Memulihkan..." : "Pulihkan"}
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
                            <DropdownMenuItem disabled={duplicatingId === post.id} onClick={() => handleDuplicate(post.id)}>
                              <Copy className="mr-2 h-4 w-4" />{duplicatingId === post.id ? "Menyalin..." : "Duplikat"}
                            </DropdownMenuItem>
                            <DropdownMenuItem className="text-destructive focus:text-destructive" onClick={() => setDeleteTarget(post)}>
                              <Trash2 className="mr-2 h-4 w-4" />Hapus
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      )}
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
      </div>

      {/* Mobile card grid */}
      <div className="md:hidden space-y-3">
        {loading ? (
          Array.from({ length: 4 }).map((_, i) => (
            <Card key={i} className="p-4">
              <Skeleton className="h-4 w-3/4 mb-2" />
              <Skeleton className="h-3 w-1/2 mb-3" />
              <div className="flex gap-2"><Skeleton className="h-5 w-16 rounded-full" /><Skeleton className="h-3 w-20" /></div>
            </Card>
          ))
        ) : posts.length === 0 ? (
          <Card className="p-8">
            <div className="flex flex-col items-center gap-3 text-muted-foreground">
              <FileText className="h-10 w-10 opacity-30" />
              <div className="text-center">
                <p className="font-medium">Tidak ada berita ditemukan</p>
                <p className="text-sm">{search || statusFilter ? "Coba ubah filter pencarian" : "Tulis berita baru untuk memulai"}</p>
              </div>
            </div>
          </Card>
        ) : (
          posts.map((post) => (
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
                      <Button size="sm" variant="outline" disabled={restoringId === post.id} onClick={() => handleRestore(post.id)}>
                        <RotateCcw className="mr-2 h-4 w-4" />
                        {restoringId === post.id ? "Memulihkan..." : "Pulihkan"}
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
                        <DropdownMenuItem disabled={duplicatingId === post.id} onClick={() => handleDuplicate(post.id)}>
                          <Copy className="mr-2 h-4 w-4" />{duplicatingId === post.id ? "Menyalin..." : "Duplikat"}
                        </DropdownMenuItem>
                        <DropdownMenuItem className="text-destructive focus:text-destructive" onClick={() => setDeleteTarget(post)}>
                          <Trash2 className="mr-2 h-4 w-4" />Hapus
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  )}
                </div>
              </div>
            </Card>
          ))
        )}
      </div>

      {/* Pagination */}
      <Pagination
        currentPage={page}
        totalPages={meta.last_page}
        onPageChange={setPage}
      />

      {/* Delete confirmation dialog */}
      <Dialog open={!!deleteTarget} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Hapus Berita</DialogTitle>
            <DialogDescription>
              Apakah Anda yakin ingin menghapus &ldquo;{deleteTarget?.title}&rdquo;? Konten dipindahkan ke Sampah dan dapat dipulihkan oleh Admin IT.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleteTarget(null)} disabled={deleting}>Batal</Button>
            <Button variant="destructive" onClick={handleDelete} disabled={deleting}>{deleting ? "Menghapus..." : "Hapus"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}