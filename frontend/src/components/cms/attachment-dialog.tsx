"use client";

import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

interface AttachmentDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onUpload: (file: File, title: string) => Promise<void>;
}

const ALLOWED_EXTENSIONS = [
  ".pdf", ".doc", ".docx", ".xls", ".xlsx", ".ppt", ".pptx",
  ".zip", ".rar", ".7z",
  ".txt", ".csv",
  ".jpg", ".jpeg", ".png", ".gif", ".webp",
  ".mp3", ".mp4", ".webm",
];

export function AttachmentDialog({ open, onOpenChange, onUpload }: AttachmentDialogProps) {
  const [file, setFile] = useState<File | null>(null);
  const [title, setTitle] = useState("");
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (open) {
      setFile(null);
      setTitle("");
      setError("");
    }
  }, [open]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0] ?? null;
    setFile(f);
    setError("");
    if (f) {
      const base = f.name.replace(/\.[^.]+$/, "").replace(/[-_]/g, " ");
      setTitle((prev) => prev || base);
    }
  };

  const handleConfirm = async () => {
    if (!file) return;
    const ext = "." + file.name.split(".").pop()!.toLowerCase();
    if (!ALLOWED_EXTENSIONS.includes(ext)) {
      setError(`Format tidak didukung: ${ext}`);
      return;
    }
    setUploading(true);
    try {
      await onUpload(file, title || file.name);
    } catch (err: unknown) {
      // Surface the HTTP status + server message so the next failure is immediately diagnostic
      if (err instanceof Error) {
        const adminErr = err as { status?: number; message?: string };
        const msg = adminErr.message ?? "";
        const status = adminErr.status;
        if (status && msg) {
          setError(`(${status}) ${msg}`);
        } else if (status) {
          setError(`Gagal mengunggah file (${status}).`);
        } else if (msg) {
          setError(msg.length > 60 ? `${msg.slice(0, 57)}…` : msg);
        } else {
          setError("Gagal mengunggah file.");
        }
      } else {
        setError("Gagal mengunggah file.");
      }
    } finally {
      setUploading(false);
    }
  };

  const isPdf = file?.type === "application/pdf" || file?.name.toLowerCase().endsWith(".pdf");

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Sisipkan Lampiran</DialogTitle>
        </DialogHeader>
        <div className="py-4 space-y-4">
          <div className="space-y-2">
            <Label htmlFor="attach-file">Pilih File</Label>
            <Input
              id="attach-file"
              type="file"
              accept={ALLOWED_EXTENSIONS.join(",")}
              onChange={handleFileChange}
            />
            {file && (
              <p className="text-xs text-muted-foreground">
                Dipilih: {file.name} ({(file.size / 1024 / 1024).toFixed(2)} MB)
              </p>
            )}
          </div>
          <div className="space-y-2">
            <Label htmlFor="attach-title">Judul Tampilan (opsional)</Label>
            <Input
              id="attach-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Nama file untuk ditampilkan"
            />
          </div>
          {error && <p className="text-sm text-destructive">{error}</p>}
          {isPdf && (
            <p className="text-xs text-muted-foreground">
              PDF terdeteksi — Anda akan diminta memilih tampilan setelah mengunggah.
            </p>
          )}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Batal</Button>
          <Button onClick={handleConfirm} disabled={!file || uploading}>
            {uploading ? "Mengunggah..." : "Lanjutkan"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
