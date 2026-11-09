'use client';

import { useState } from 'react';

import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useAsyncAction } from "@/hooks/use-async-action";
import { renameMediaFile } from '@/lib/cms-admin-client';

import type { AdminMediaFile } from '@/lib/cms-admin-types';

interface FileRenameModalProps {
  file: AdminMediaFile;
  isOpen: boolean;
  onClose: () => void;
  onUpdate: () => void;
}

export function FileRenameModal({ file, isOpen, onClose, onUpdate }: FileRenameModalProps) {
  const extension = file.original_name.split('.').pop() || '';
  const nameWithoutExt = file.original_name.replace(/\.[^/.]+$/, '');

  const [filename, setFilename] = useState(nameWithoutExt);
  // One rename at a time: start() is the synchronous guard behind the
  // disabled button, so a double click cannot send two renames.
  const { state: rename, start: startRename } = useAsyncAction();
  const isSaving = rename.status === "pending";

  const handleSave = async () => {
    if (!filename.trim()) return;

    if (!startRename()) return;
    try {
      await renameMediaFile(file.id, filename);
      onUpdate();
      onClose();
    } catch (error) {
      console.error('Failed to rename:', error);
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Ganti Nama</DialogTitle>
        </DialogHeader>

        <div className="space-y-4">
          <div>
            <Label htmlFor="filename">Nama Berkas</Label>
            <div className="flex items-center gap-2">
              <Input
                id="filename"
                value={filename}
                onChange={(e) => setFilename(e.target.value)}
                placeholder="filename"
                className="flex-1"
              />
              <span className="text-muted-foreground">.{extension}</span>
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              Ekstensi berkas akan dipertahankan
            </p>
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={isSaving}>
            Batal
          </Button>
          <Button onClick={handleSave} disabled={isSaving || !filename.trim()}>
            {isSaving ? 'Menyimpan...' : 'Simpan'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}