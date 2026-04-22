'use client';

import { Star, StarOff, Download, Trash2, RefreshCw, FolderPlus } from 'lucide-react';
import { useState } from 'react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  bulkToggleFileFavorite,
  bulkTrashMediaFiles,
  bulkRestoreMediaFiles,
  bulkDownloadMediaFiles,
  addFilesToCollection,
  listCollections,
} from '@/lib/cms-admin-client';

import type { AdminCollection } from '@/lib/cms-admin-types';


interface BulkActionsBarProps {
  selectedCount: number;
  selectedFiles: Array<{ id: number }>;
  onClearSelection: () => void;
  onActionComplete: () => void;
  view: 'files' | 'trash';
}

export function BulkActionsBar({
  selectedCount,
  selectedFiles,
  onClearSelection,
  onActionComplete,
  view,
}: BulkActionsBarProps) {
  const [isLoading, setIsLoading] = useState(false);
  const [showCollectionDialog, setShowCollectionDialog] = useState(false);
  const [collections, setCollections] = useState<AdminCollection[]>([]);
  const [selectedCollectionId, setSelectedCollectionId] = useState<number | null>(null);
  const fileIds = selectedFiles.map((f) => f.id);

  const handleOpenCollectionDialog = async () => {
    const result = await listCollections({ per_page: 100 });
    setCollections(result.data);
    setSelectedCollectionId(null);
    setShowCollectionDialog(true);
  };

  const handleAddToCollection = async () => {
    if (!selectedCollectionId) return;
    setIsLoading(true);
    try {
      await addFilesToCollection(selectedCollectionId, fileIds);
      setShowCollectionDialog(false);
      onActionComplete();
    } finally {
      setIsLoading(false);
    }
  };

  const handleBulkFavorite = async (isFavorite: boolean) => {
    setIsLoading(true);
    try {
      await bulkToggleFileFavorite(fileIds, isFavorite);
      onActionComplete();
    } finally {
      setIsLoading(false);
    }
  };

  const handleBulkTrash = async () => {
    const confirmed = confirm(`Pindahkan ${selectedCount} berkas ke sampah?`);
    if (!confirmed) return;

    setIsLoading(true);
    try {
      await bulkTrashMediaFiles(fileIds);
      onActionComplete();
    } finally {
      setIsLoading(false);
    }
  };

  const handleBulkRestore = async () => {
    setIsLoading(true);
    try {
      await bulkRestoreMediaFiles(fileIds);
      onActionComplete();
    } finally {
      setIsLoading(false);
    }
  };

  const handleBulkDownload = async () => {
    setIsLoading(true);
    try {
      await bulkDownloadMediaFiles(fileIds);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="flex items-center gap-4 p-4 bg-muted/50 rounded-lg border">
      <Badge variant="secondary" className="text-sm">
        {selectedCount} dipilih
      </Badge>

      <div className="flex items-center gap-2 flex-1">
        {view === 'files' && (
          <>
            <Button
              size="sm"
              variant="outline"
              onClick={() => handleBulkFavorite(true)}
              disabled={isLoading}
            >
              <Star className="h-4 w-4 mr-2" />
              Favoritkan
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => handleBulkFavorite(false)}
              disabled={isLoading}
            >
              <StarOff className="h-4 w-4 mr-2" />
              Hapus Favorit
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={handleBulkTrash}
              disabled={isLoading}
            >
              <Trash2 className="h-4 w-4 mr-2" />
              Sampah
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={handleOpenCollectionDialog}
              disabled={isLoading}
            >
              <FolderPlus className="h-4 w-4 mr-2" />
              Koleksi
            </Button>
          </>
        )}

        {view === 'trash' && (
          <Button
            size="sm"
            variant="outline"
            onClick={handleBulkRestore}
            disabled={isLoading}
          >
            <RefreshCw className="h-4 w-4 mr-2" />
            Kembalikan
          </Button>
        )}

        <Button
          size="sm"
          variant="outline"
          onClick={handleBulkDownload}
          disabled={isLoading}
        >
          <Download className="h-4 w-4 mr-2" />
          Unduh
        </Button>
      </div>

      <Button size="sm" variant="ghost" onClick={onClearSelection}>
        Batalkan
      </Button>

      {isLoading && (
        <div className="text-sm text-muted-foreground">Memproses...</div>
      )}

      <Dialog open={showCollectionDialog} onOpenChange={setShowCollectionDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Tambah ke Koleksi</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            {collections.length === 0 ? (
              <p className="text-sm text-muted-foreground text-center py-4">
                Belum ada koleksi. Buat koleksi terlebih dahulu.
              </p>
            ) : (
              <div className="space-y-2">
                {collections.map((col) => (
                  <Button
                    key={col.id}
                    variant={selectedCollectionId === col.id ? "default" : "outline"}
                    className="w-full justify-start"
                    onClick={() => setSelectedCollectionId(col.id)}
                  >
                    {col.name}
                    {col.media_count !== undefined && (
                      <Badge variant="secondary" className="ml-auto">
                        {col.media_count}
                      </Badge>
                    )}
                  </Button>
                ))}
              </div>
            )}
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" onClick={() => setShowCollectionDialog(false)}>
                Batal
              </Button>
              <Button
                onClick={handleAddToCollection}
                disabled={!selectedCollectionId || isLoading}
              >
                Tambah
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
