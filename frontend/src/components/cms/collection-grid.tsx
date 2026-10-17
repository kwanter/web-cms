'use client';

import { Plus, Search, FolderOpen } from 'lucide-react';
import { useState } from 'react';

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { deleteCollection } from '@/lib/cms-admin-client';

import { CollectionCard } from './collection-card';
import { CreateCollectionModal } from './create-collection-modal';


import type { AdminCollection, AdminPaginatedResponse } from '@/lib/cms-admin-types';

interface CollectionGridProps {
  collections: AdminPaginatedResponse<AdminCollection>;
  currentPage: number;
  search: string;
  canManage: boolean;
  onSearchChange: (search: string) => void;
  onPageChange: (page: number) => void;
}

export function CollectionGrid({ collections, currentPage, search, canManage, onSearchChange, onPageChange }: CollectionGridProps) {
  const [deleteId, setDeleteId] = useState<number | null>(null);
  const [showCreate, setShowCreate] = useState(false);

  const handleDelete = async () => {
    if (deleteId) {
      await deleteCollection(deleteId);
      setDeleteId(null);
      window.location.reload();
    }
  };

  return (
    <div className="space-y-6">
      {/* Actions Bar */}
      <div className="flex items-center justify-between gap-4">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Cari koleksi..."
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            className="pl-10"
          />
        </div>
        {canManage && (
          <Button onClick={() => setShowCreate(true)}>
            <Plus className="h-4 w-4 mr-2" />
            Buat Koleksi
          </Button>
        )}
      </div>

      {/* Collections Grid */}
      {collections.data.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-12">
            <FolderOpen className="h-12 w-12 text-muted-foreground mb-4" />
            <h3 className="text-lg font-semibold mb-2">Belum Ada Koleksi</h3>
            <p className="text-muted-foreground mb-4">
              {canManage ? "Buat koleksi pertama Anda untuk mengorganisir file media." : "Koleksi belum tersedia."}
            </p>
            {canManage && (
              <Button onClick={() => setShowCreate(true)}>
                <Plus className="h-4 w-4 mr-2" />
                Buat Koleksi
              </Button>
            )}
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {collections.data.map((collection) => (
            <CollectionCard
              key={collection.id}
              collection={collection}
              canManage={canManage}
              onDelete={() => setDeleteId(collection.id)}
            />
          ))}
        </div>
      )}

      {/* Pagination */}
      {collections.meta.last_page > 1 && (
        <div className="flex justify-center gap-2">
          {currentPage > 1 && (
            <Button variant="outline" onClick={() => onPageChange(currentPage - 1)}>
              ← Sebelumnya
            </Button>
          )}
          <span className="py-2 px-4 text-sm text-muted-foreground">
            Halaman {currentPage} dari {collections.meta.last_page}
          </span>
          {currentPage < collections.meta.last_page && (
            <Button variant="outline" onClick={() => onPageChange(currentPage + 1)}>
              Selanjutnya →
            </Button>
          )}
        </div>
      )}

      {/* Delete Confirmation Dialog */}
      {canManage && (
        <AlertDialog open={deleteId !== null} onOpenChange={() => setDeleteId(null)}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Hapus Koleksi?</AlertDialogTitle>
              <AlertDialogDescription>
                Tindakan ini tidak dapat dibatalkan. Koleksi dan semua file di dalamnya akan dihapus.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Batal</AlertDialogCancel>
              <AlertDialogAction onClick={handleDelete}>Hapus</AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      )}

      {/* Create Collection Modal */}
      {canManage && <CreateCollectionModal open={showCreate} onOpenChange={setShowCreate} />}
    </div>
  );
}
