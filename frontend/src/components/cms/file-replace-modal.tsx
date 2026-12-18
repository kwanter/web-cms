'use client';

import { useRef, useState } from 'react';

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
import { Progress } from '@/components/ui/progress';
import { useObjectUrlPool } from '@/hooks/use-object-url-pool';
import { MAX_MEDIA_UPLOAD_BYTES, replaceMediaFile } from '@/lib/cms-admin-client';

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
  // Holds the id of the in-flight replace, or null when the dialog is idle.
  // Keeping the id (not a boolean) lets a superseded request see that it no
  // longer owns the pending state and leave it to whatever replaced it.
  const [pendingRequestId, setPendingRequestId] = useState<number | null>(null);
  const [localPreview, setLocalPreview] = useState<string | null>(null);
  // A failed swap used to reach console.error only: the dialog re-enabled with
  // no explanation. The message now renders above the footer.
  const [error, setError] = useState<string | null>(null);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  // Mirrors `localPreview` for the async paths, which may run after a re-render.
  const localPreviewRef = useRef<string | null>(null);
  // Invalidates an in-flight replacement when the dialog closes or the pick
  // changes, so an abandoned response cannot drive the current dialog.
  const requestId = useRef(0);
  const { create: createObjectUrl, revoke: revokeObjectUrl } = useObjectUrlPool();
  const isReplacing = pendingRequestId !== null;

  /** Swap the pending local preview, releasing the URL it supersedes. */
  const setPreview = (url: string | null) => {
    const previous = localPreviewRef.current;
    if (previous && previous !== url) revokeObjectUrl(previous);
    localPreviewRef.current = url;
    setLocalPreview(url);
  };

  const handleSelectFile = (next: File | null) => {
    // A new pick owns the dialog, so any in-flight replace is abandoned: it must
    // neither close this dialog nor keep it locked once it lands.
    requestId.current += 1;
    setPendingRequestId(null);
    setError(null);
    setUploadProgress(null);
    setPreview(next && next.type.startsWith('image/') ? createObjectUrl(next) : null);
    setSelectedFile(next);
  };

  const handleReplace = async () => {
    if (!selectedFile) return;

    if (selectedFile.size > MAX_MEDIA_UPLOAD_BYTES) {
      setError('Ukuran berkas melebihi batas maksimal 100 MB.');
      return;
    }

    const activeRequest = requestId.current + 1;
    requestId.current = activeRequest;
    setPendingRequestId(activeRequest);
    setUploadProgress(0);
    setError(null);
    try {
      await replaceMediaFile(file.id, selectedFile, keepMetadata, {
        onProgress: (pct) => {
          if (requestId.current === activeRequest) setUploadProgress(pct);
        },
      });
      // The swap happened on the server, so the caller still needs a refresh.
      onUpdate();
      if (requestId.current !== activeRequest) return;
      setPreview(null);
      onClose();
    } catch (caught) {
      // A superseded request must not paint the dialog that replaced it.
      if (requestId.current !== activeRequest) return;
      setError(
        caught instanceof Error && caught.message
          ? caught.message
          : 'Gagal mengganti berkas. Coba lagi.',
      );
    } finally {
      // Only the newest request may unlock the dialog; an abandoned one leaves
      // the state owned by whatever replaced it.
      setPendingRequestId((current) => (current === activeRequest ? null : current));
      setUploadProgress(null);
    }
  };

  const handleOpenChange = (open: boolean) => {
    // Radix can also ask to open; this dialog is controlled by its parent.
    if (open) return;
    requestId.current += 1;
    setPendingRequestId(null);
    setError(null);
    setUploadProgress(null);
    setPreview(null);
    setSelectedFile(null);
    onClose();
  };

  return (
    <Dialog open={isOpen} onOpenChange={handleOpenChange}>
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
              disabled={isReplacing}
              onChange={(e) => handleSelectFile(e.target.files?.[0] || null)}
              accept="image/*,video/*,.pdf,.doc,.docx"
            />
            <p className="mt-1 text-xs text-muted-foreground">Maksimal 100 MB.</p>
            {isReplacing && uploadProgress !== null ? (
              <div className="mt-2 space-y-1">
                <Progress value={uploadProgress} />
                <p className="text-xs text-muted-foreground">Mengunggah... {uploadProgress}%</p>
              </div>
            ) : null}
            {localPreview ? (
              <img
                src={localPreview}
                alt="Pratinjau berkas pengganti"
                className="mt-2 h-32 w-full rounded-md border object-cover"
              />
            ) : null}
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

        {error ? (
          <p className="rounded-md bg-destructive/10 p-3 text-sm text-destructive" role="alert">
            {error}
          </p>
        ) : null}

        <DialogFooter>
          <Button variant="outline" onClick={() => handleOpenChange(false)} disabled={isReplacing}>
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