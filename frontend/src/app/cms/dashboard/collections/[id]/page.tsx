"use client";

import {
  ArrowLeft,
  FolderOpen,
  Pencil,
  Trash2,
  Plus,
  X,
  Loader2,
  Image as ImageIcon,
} from "lucide-react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useState, useEffect, useCallback } from "react";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useAdminResource } from "@/hooks/use-admin-resource";
import {
  getCollection,
  getCollectionMedia,
  deleteCollection,
  removeFileFromCollection,
  addFilesToCollection,
  listMediaFiles,
} from "@/lib/cms-admin-client";
import { formatBytes, formatDate } from "@/lib/file-utils";

import type {
  AdminCollection,
  AdminMediaFile,
  AdminPaginatedResponse,
} from "@/lib/cms-admin-types";

export default function CollectionDetailPage() {
  const params = useParams();
  const router = useRouter();
  const collectionId = Number(params.id);

  const [mediaResultState, setMediaResultState] =
    useState<AdminPaginatedResponse<AdminMediaFile> | null>(null);
  const [showDelete, setShowDelete] = useState(false);
  const [showAddMedia, setShowAddMedia] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);

  const { data, loading } = useAdminResource<{
    collection: AdminCollection;
    media: AdminPaginatedResponse<AdminMediaFile>;
  }>(
    async () => {
      const [col, media] = await Promise.all([getCollection(collectionId), getCollectionMedia(collectionId)]);
      return { collection: col, media };
    },
    [collectionId],
  );
  const collection = data?.collection ?? null;

  // Pagination/removal mutate a local copy; fall back to the initial page from the hook.
  const mediaResult = mediaResultState ?? data?.media ?? null;

  const fetchMedia = useCallback(
    (page: number) => {
      getCollectionMedia(collectionId, { page, per_page: 24 }).then(
        (result) => {
          setMediaResultState(result);
          setCurrentPage(page);
        }
      );
    },
    [collectionId]
  );

  const handleDelete = async () => {
    await deleteCollection(collectionId);
    router.push("/cms/dashboard/collections");
  };

  const handleRemoveMedia = async (mediaId: number) => {
    await removeFileFromCollection(collectionId, mediaId);
    fetchMedia(currentPage);
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="flex items-center gap-4">
          <Button variant="ghost" size="icon" asChild>
            <Link href="/cms/dashboard/collections">
              <ArrowLeft className="h-4 w-4" />
            </Link>
          </Button>
          <Loader2 className="h-5 w-5 animate-spin" />
        </div>
      </div>
    );
  }

  if (!collection) {
    return (
      <div className="space-y-6">
        <div className="flex items-center gap-4">
          <Button variant="ghost" size="icon" asChild>
            <Link href="/cms/dashboard/collections">
              <ArrowLeft className="h-4 w-4" />
            </Link>
          </Button>
          <p className="text-muted-foreground">Koleksi tidak ditemukan.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-4">
          <Button variant="ghost" size="icon" asChild>
            <Link href="/cms/dashboard/collections">
              <ArrowLeft className="h-4 w-4" />
            </Link>
          </Button>
          <div>
            <h1 className="text-2xl font-bold">{collection.name}</h1>
            {collection.description && (
              <p className="text-muted-foreground">{collection.description}</p>
            )}
            <div className="flex items-center gap-2 mt-1 text-sm text-muted-foreground">
              <FolderOpen className="h-4 w-4" />
              <span>
                {mediaResult?.meta.total ?? 0} file
              </span>
              {collection.creator && <span>· Dibuat oleh {collection.creator.name}</span>}
              <span>· {formatDate(collection.created_at)}</span>
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" asChild>
            <Link href={`/cms/dashboard/collections/${collectionId}/edit`}>
              <Pencil className="h-4 w-4 mr-2" />
              Edit
            </Link>
          </Button>
          <Button variant="outline" className="text-destructive" onClick={() => setShowDelete(true)}>
            <Trash2 className="h-4 w-4 mr-2" />
            Hapus
          </Button>
        </div>
      </div>

      {/* Add Media Button */}
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold">File Media</h2>
        <Button onClick={() => setShowAddMedia(true)}>
          <Plus className="h-4 w-4 mr-2" />
          Tambah File
        </Button>
      </div>

      {/* Media Grid */}
      {!mediaResult || mediaResult.data.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-12">
            <ImageIcon className="h-12 w-12 text-muted-foreground mb-4" />
            <h3 className="text-lg font-semibold mb-2">Belum Ada File</h3>
            <p className="text-muted-foreground mb-4">
              Tambahkan file media ke koleksi ini.
            </p>
            <Button onClick={() => setShowAddMedia(true)}>
              <Plus className="h-4 w-4 mr-2" />
              Tambah File
            </Button>
          </CardContent>
        </Card>
      ) : (
        <>
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6 gap-4">
            {mediaResult.data.map((file) => (
              <Card key={file.id} className="group relative overflow-hidden">
                <CardContent className="p-3">
                  <div className="aspect-square rounded-md overflow-hidden bg-muted mb-2 flex items-center justify-center">
                    {file.is_image ? (
                      <img
                        src={file.url}
                        alt={file.alt_text || file.original_name}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <span className="text-3xl">
                        {file.mime_type.startsWith("video/")
                          ? "🎬"
                          : file.mime_type === "application/pdf"
                            ? "📄"
                            : "📎"}
                      </span>
                    )}
                  </div>
                  <p className="text-xs truncate font-medium">
                    {file.original_name}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {formatBytes(file.size)}
                  </p>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="absolute top-1 right-1 h-7 w-7 opacity-0 group-hover:opacity-100 transition-opacity"
                    onClick={() => handleRemoveMedia(file.id)}
                    title="Hapus dari koleksi"
                  >
                    <X className="h-4 w-4" />
                  </Button>
                </CardContent>
              </Card>
            ))}
          </div>

          {/* Pagination */}
          {mediaResult.meta.last_page > 1 && (
            <div className="flex justify-center gap-2">
              <Button
                variant="outline"
                disabled={currentPage === 1}
                onClick={() => fetchMedia(currentPage - 1)}
              >
                ← Sebelumnya
              </Button>
              <span className="py-2 px-4 text-sm text-muted-foreground">
                Halaman {currentPage} dari {mediaResult.meta.last_page}
              </span>
              <Button
                variant="outline"
                disabled={currentPage >= mediaResult.meta.last_page}
                onClick={() => fetchMedia(currentPage + 1)}
              >
                Selanjutnya →
              </Button>
            </div>
          )}
        </>
      )}

      {/* Delete Dialog */}
      <AlertDialog open={showDelete} onOpenChange={setShowDelete}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Hapus Koleksi?</AlertDialogTitle>
            <AlertDialogDescription>
              Koleksi &quot;{collection.name}&quot; akan dihapus. File media tidak akan
              dihapus, hanya lepas dari koleksi ini.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Batal</AlertDialogCancel>
            <AlertDialogAction onClick={handleDelete}>Hapus</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Add Media Dialog */}
      {showAddMedia && (
        <AddMediaDialog
          collectionId={collectionId}
          existingIds={
            new Set(mediaResult?.data.map((f) => f.id) ?? [])
          }
          onClose={() => setShowAddMedia(false)}
          onAdded={() => fetchMedia(currentPage)}
        />
      )}
    </div>
  );
}

function AddMediaDialog({
  collectionId,
  existingIds,
  onClose,
  onAdded,
}: {
  collectionId: number;
  existingIds: Set<number>;
  onClose: () => void;
  onAdded: () => void;
}) {
  const [files, setFiles] = useState<AdminMediaFile[]>([]);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [search, setSearch] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    listMediaFiles({ per_page: 100, search: search || undefined }).then(
      (result) => {
        setFiles(
          result.data.filter((f) => !existingIds.has(f.id))
        );
      }
    );
  }, [search, existingIds]);

  const handleAdd = async () => {
    if (selected.size === 0) return;
    setSubmitting(true);
    try {
      await addFilesToCollection(collectionId, Array.from(selected));
      onAdded();
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  const toggleSelect = (id: number) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent className="max-w-3xl max-h-[80vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Tambah File ke Koleksi</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <Input
            placeholder="Cari file..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          {files.length === 0 ? (
            <p className="text-center text-muted-foreground py-8">
              Tidak ada file tersedia.
            </p>
          ) : (
            <div className="grid grid-cols-3 md:grid-cols-4 gap-3">
              {files.map((file) => (
                <Card
                  key={file.id}
                  className={`cursor-pointer transition-colors ${
                    selected.has(file.id)
                      ? "ring-2 ring-primary"
                      : "hover:bg-accent"
                  }`}
                  onClick={() => toggleSelect(file.id)}
                >
                  <CardContent className="p-2">
                    <div className="aspect-square rounded-md overflow-hidden bg-muted mb-1 flex items-center justify-center">
                      {file.is_image ? (
                        <img
                          src={file.url}
                          alt={file.original_name}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <span className="text-2xl">📎</span>
                      )}
                    </div>
                    <p className="text-xs truncate">{file.original_name}</p>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
          <div className="flex items-center justify-between pt-4 border-t">
            <span className="text-sm text-muted-foreground">
              {selected.size} file dipilih
            </span>
            <div className="flex gap-2">
              <Button variant="outline" onClick={onClose}>
                Batal
              </Button>
              <Button
                onClick={handleAdd}
                disabled={selected.size === 0 || submitting}
              >
                {submitting ? (
                  <Loader2 className="h-4 w-4 animate-spin mr-2" />
                ) : (
                  <Plus className="h-4 w-4 mr-2" />
                )}
                Tambah {selected.size > 0 ? `(${selected.size})` : ""}
              </Button>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
