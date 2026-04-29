"use client";

import {
  FileText,
  MoreHorizontal,
  PenLine,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import Link from "next/link";
import { useState, useEffect, useCallback } from "react";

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
import { adminList, adminDelete } from "@/lib/cms-admin-client";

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
  const [posts, setPosts] = useState<AdminPost[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [deleteTarget, setDeleteTarget] = useState<AdminPost | null>(null);
  const [deleting, setDeleting] = useState(false);

  const fetchPosts = useCallback(async () => {
    setLoading(true);
    try {
      const params: Record<string, string | number | undefined> = { page };
      if (search) params.search = search;
      if (statusFilter) params.status = statusFilter;

      const res = await adminList<AdminPaginatedResponse<AdminPost>>(
        "admin/posts",
        params,
      );
      setPosts(Array.isArray(res.data) ? res.data : []);
      if (res.meta) {
        setTotalPages(res.meta.last_page);
        setTotal(res.meta.total);
      }
    } catch {
      // Error handled by admin client (401 redirect)
    } finally {
      setLoading(false);
    }
  }, [page, search, statusFilter]);

  useEffect(() => {
    fetchPosts();
  }, [fetchPosts]);

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await adminDelete("admin/posts", deleteTarget.id);
      setDeleteTarget(null);
      fetchPosts();
    } catch {
      // Error handled by admin client
    } finally {
      setDeleting(false);
    }
  };

  const publishedCount = posts.filter((p) => p.status === "published").length;
  const draftCount = posts.filter((p) => p.status === "draft").length;
  const scheduledCount = posts.filter((p) => p.status === "scheduled").length;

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
      {!loading && total > 0 && (
        <div className="flex gap-2 flex-wrap">
          {[
            { label: "Diterbitkan", count: publishedCount, variant: "default" as const },
            { label: "Draf", count: draftCount, variant: "secondary" as const },
            { label: "Dijadwalkan", count: scheduledCount, variant: "outline" as const },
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
              setPage(1);
            }}
            className="pl-9"
          />
        </div>
        <div className="flex gap-1 flex-wrap">
          {["", "draft", "published", "scheduled"].map((s) => (
            <Button
              key={s}
              variant={statusFilter === s ? "default" : "outline"}
              size="sm"
              onClick={() => {
                setStatusFilter(s);
                setPage(1);
              }}
            >
              {s ? STATUS_LABEL[s] : "Semua"}
            </Button>
          ))}
        </div>
      </div>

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
                      <Link href={`/cms/dashboard/posts/${post.id}/edit`} className="font-medium hover:underline">
                        {post.title}
                      </Link>
                      {post.excerpt && (
                        <p className="text-xs text-muted-foreground mt-0.5 line-clamp-1">{post.excerpt}</p>
                      )}
                    </TableCell>
                    <TableCell>
                      <Badge variant={STATUS_VARIANT[post.status] ?? "secondary"}>{STATUS_LABEL[post.status] ?? post.status}</Badge>
                    </TableCell>
                    <TableCell className="text-sm text-muted-foreground">{post.type_category ?? "—"}</TableCell>
                    <TableCell className="text-sm text-muted-foreground">
                      {new Date(post.created_at ?? "").toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" })}
                    </TableCell>
                    <TableCell>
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
                          <DropdownMenuItem className="text-destructive focus:text-destructive" onClick={() => setDeleteTarget(post)}>
                            <Trash2 className="mr-2 h-4 w-4" />Hapus
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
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
                <Link href={`/cms/dashboard/posts/${post.id}/edit`} className="flex-1 min-w-0">
                  <p className="font-medium truncate">{post.title}</p>
                  {post.excerpt && <p className="text-xs text-muted-foreground mt-0.5 line-clamp-1">{post.excerpt}</p>}
                  <p className="text-xs text-muted-foreground mt-1">{post.type_category ?? "—"} · {new Date(post.created_at ?? "").toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" })}</p>
                </Link>
                <div className="flex items-center gap-2 shrink-0">
                  <Badge variant={STATUS_VARIANT[post.status] ?? "secondary"} className="text-xs">{STATUS_LABEL[post.status] ?? post.status}</Badge>
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button variant="ghost" size="icon" className="h-7 w-7"><MoreHorizontal className="h-4 w-4" /></Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuItem asChild>
                        <Link href={`/cms/dashboard/posts/${post.id}/edit`}><PenLine className="mr-2 h-4 w-4" />Edit</Link>
                      </DropdownMenuItem>
                      <DropdownMenuItem className="text-destructive focus:text-destructive" onClick={() => setDeleteTarget(post)}>
                        <Trash2 className="mr-2 h-4 w-4" />Hapus
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
              </div>
            </Card>
          ))
        )}
      </div>

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
          <p className="text-sm text-muted-foreground">Halaman {page} dari {totalPages}</p>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))}>Sebelumnya</Button>
            <Button variant="outline" size="sm" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)}>Berikutnya</Button>
          </div>
        </div>
      )}

      {/* Delete confirmation dialog */}
      <Dialog open={!!deleteTarget} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Hapus Berita</DialogTitle>
            <DialogDescription>
              Apakah Anda yakin ingin menghapus &ldquo;{deleteTarget?.title}&rdquo;? Tindakan ini tidak dapat dibatalkan.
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