"use client";

import {
  ArrowLeft,
  FolderOpen,
  Pencil,
  Trash2,
  Plus,
  Loader2,
  Image as ImageIcon,
} from "lucide-react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useState } from "react";

import { CollectionAddMediaDialog } from "@/components/cms/collection-add-media-dialog";
import { CollectionMediaGrid } from "@/components/cms/collection-media-grid";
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
import { useAdminResource } from "@/hooks/use-admin-resource";
import { useAuth } from "@/hooks/use-auth";
import { useCollectionMedia } from "@/hooks/use-collection-media";
import {
  getCollection,
  getCollectionMedia,
  deleteCollection,
} from "@/lib/cms-admin-client";
import { formatDate } from "@/lib/file-utils";

import type {
  AdminCollection,
  AdminMediaFile,
  AdminPaginatedResponse,
} from "@/lib/cms-admin-types";

export default function CollectionDetailPage() {
  const params = useParams();
  const router = useRouter();
  const { isAdminIt } = useAuth();
  const collectionId = Number(params.id);

  const [showDelete, setShowDelete] = useState(false);
  const [showAddMedia, setShowAddMedia] = useState(false);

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

  const { mediaResult, currentPage, fetchMedia, removeMedia } =
    useCollectionMedia(collectionId, data?.media ?? null);

  const handleDelete = async () => {
    await deleteCollection(collectionId);
    router.push("/cms/dashboard/collections");
  };

  if (loading || !collection) {
    return (
      <div className="space-y-6">
        <div className="flex items-center gap-4">
          <Button variant="ghost" size="icon" asChild>
            <Link href="/cms/dashboard/collections">
              <ArrowLeft className="h-4 w-4" />
            </Link>
          </Button>
          {loading ? (
            <Loader2 className="h-5 w-5 animate-spin" />
          ) : (
            <p className="text-muted-foreground">Koleksi tidak ditemukan.</p>
          )}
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
        {isAdminIt && (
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
        )}
      </div>

      {/* Add Media Button */}
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold">File Media</h2>
        {isAdminIt && (
          <Button onClick={() => setShowAddMedia(true)}>
            <Plus className="h-4 w-4 mr-2" />
            Tambah File
          </Button>
        )}
      </div>

      {/* Media Grid */}
      {!mediaResult || mediaResult.data.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-12">
            <ImageIcon className="h-12 w-12 text-muted-foreground mb-4" />
            <h3 className="text-lg font-semibold mb-2">Belum Ada File</h3>
            {isAdminIt && (
              <>
                <p className="text-muted-foreground mb-4">
                  Tambahkan file media ke koleksi ini.
                </p>
                <Button onClick={() => setShowAddMedia(true)}>
                  <Plus className="h-4 w-4 mr-2" />
                  Tambah File
                </Button>
              </>
            )}
          </CardContent>
        </Card>
      ) : (
        <CollectionMediaGrid
          mediaResult={mediaResult}
          currentPage={currentPage}
          onPageChange={fetchMedia}
          onRemove={isAdminIt ? removeMedia : undefined}
        />
      )}

      {/* Delete Dialog */}
      {isAdminIt && (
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
      )}

      {/* Add Media Dialog */}
      {isAdminIt && showAddMedia && (
        <CollectionAddMediaDialog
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
