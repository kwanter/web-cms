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
import { bulkRenameFiles, type BulkRenameMode, type BulkRenameResult } from '@/lib/cms-admin-client';

interface BatchRenameModalProps {
  fileIds: number[];
  isOpen: boolean;
  onClose: () => void;
  onComplete: (results: BulkRenameResult[]) => void;
}

export function BatchRenameModal({
  fileIds,
  isOpen,
  onClose,
  onComplete,
}: BatchRenameModalProps) {
  const [mode, setMode] = useState<BulkRenameMode>('pattern');
  const [pattern, setPattern] = useState('{name}_{counter}');
  const [find, setFind] = useState('');
  const [replace, setReplace] = useState('');
  const [isRenaming, setIsRenaming] = useState(false);

  const handleRename = async () => {
    setIsRenaming(true);
    try {
      const options =
        mode === 'pattern'
          ? { pattern }
          : { find, replace };

      const response = await bulkRenameFiles(fileIds, mode, options);
      onComplete(response.results);
      onClose();
    } catch (error) {
      console.error('Failed to rename files:', error);
    } finally {
      setIsRenaming(false);
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Batch Rename ({fileIds.length} files)</DialogTitle>
        </DialogHeader>

        <div className="space-y-4">
          <div>
            <Label>Rename Mode</Label>
            <div className="flex gap-2 mt-2">
              <Button
                size="sm"
                variant={mode === 'pattern' ? 'default' : 'outline'}
                onClick={() => setMode('pattern')}
              >
                Pattern
              </Button>
              <Button
                size="sm"
                variant={mode === 'replace' ? 'default' : 'outline'}
                onClick={() => setMode('replace')}
              >
                Find & Replace
              </Button>
            </div>
          </div>

          {mode === 'pattern' && (
            <div>
              <Label htmlFor="pattern">Pattern</Label>
              <Input
                id="pattern"
                value={pattern}
                onChange={(e) => setPattern(e.target.value)}
                placeholder="{name}_{counter}"
                className="mt-1"
              />
              <p className="text-xs text-muted-foreground mt-1">
                Placeholders: {'{name}'} (original name), {'{counter}'} (001, 002...), {'{date}'} (2024-01-15)
              </p>
            </div>
          )}

          {mode === 'replace' && (
            <div className="space-y-4">
              <div>
                <Label htmlFor="find">Find</Label>
                <Input
                  id="find"
                  value={find}
                  onChange={(e) => setFind(e.target.value)}
                  placeholder="Text to find"
                  className="mt-1"
                />
              </div>
              <div>
                <Label htmlFor="replace">Replace with</Label>
                <Input
                  id="replace"
                  value={replace}
                  onChange={(e) => setReplace(e.target.value)}
                  placeholder="Replacement text"
                  className="mt-1"
                />
              </div>
            </div>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={isRenaming}>
            Cancel
          </Button>
          <Button onClick={handleRename} disabled={isRenaming}>
            {isRenaming ? 'Renaming...' : `Rename ${fileIds.length} Files`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}