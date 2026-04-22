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
import { replaceMediaFile } from '@/lib/cms-admin-client';

import type { AdminMediaFile } from '@/lib/cms-admin-types';

interface FileReplaceModalProps {
  file: AdminMediaFile;
  isOpen: boolean;
  onClose: () => void;
  onUpdate: () => void;
}

export function FileReplaceModal({ file, isOpen, onClose, onUpdate }: FileReplaceModalProps) {
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [keepMetadata, setKeepMetadata] = useState(true);
  const [isReplacing, setIsReplacing] = useState(false);

  const handleReplace = async () => {
    if (!selectedFile) return;

    setIsReplacing(true);
    try {
      await replaceMediaFile(file.id, selectedFile, keepMetadata);
      onUpdate();
      onClose();
    } catch (error) {
      console.error('Failed to replace:', error);
    } finally {
      setIsReplacing(false);
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Ganti Berkas</DialogTitle>
        </DialogHeader>

        <div className="space-y-4">
          <div>
            <Label htmlFor="file">Berkas Baru</Label>
            <Input
              id="file"
              type="file"
              onChange={(e) => setSelectedFile(e.target.files?.[0] || null)}
              accept="image/*,video/*,.pdf,.doc,.docx"
            />
            {selectedFile && (
              <p className="text-xs text-muted-foreground mt-1">
                Dipilih: {selectedFile.name}
              </p>
            )}
          </div>

          <div className="flex items-center gap-2">
            <input
              type="checkbox"
              id="keep_metadata"
              checked={keepMetadata}
              onChange={(e) => setKeepMetadata(e.target.checked)}
              className="rounded border-input"
            />
            <Label htmlFor="keep_metadata" className="text-sm font-normal">
              Pertahankan metadata (alt text, deskripsi)
            </Label>
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={isReplacing}>
            Batal
          </Button>
          <Button onClick={handleReplace} disabled={isReplacing || !selectedFile}>
            {isReplacing ? 'Mengganti...' : 'Ganti'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}