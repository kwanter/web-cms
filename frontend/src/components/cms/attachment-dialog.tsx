"use client";

import { Search, FileText, Image, Video, File } from "lucide-react";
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
import { adminList } from "@/lib/cms-admin-client";

import type {
  AdminMediaFile,
  AdminPaginatedResponse,
} from "@/lib/cms-admin-types";

interface AttachmentDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onUpload: (file: File, title: string) => Promise<void>;
  /** Insert a file from library (no upload needed). Passes full file object so caller can detect PDF and offer viewer. */
  onInsertFromLibrary?: (file: AdminMediaFile) => void;
}

const ALLOWED_EXTENSIONS = [
  ".pdf", ".doc", ".docx", ".xls", ".xlsx", ".ppt", ".pptx",
  ".zip", ".rar", ".7z",
  ".txt", ".csv",
  ".jpg", ".jpeg", ".png", ".gif", ".webp",
  ".mp3", ".mp4", ".webm",
];

type Tab = "upload" | "library";

function FileTypeIcon({ mimeType, className }: { mimeType: string; className?: string }) {
  if (mimeType.startsWith("image/")) return <Image className={className ?? "h-4 w-4 text-blue-500"} />;
  if (mimeType.startsWith("video/")) return <Video className={className ?? "h-4 w-4 text-purple-500"} />;
  if (mimeType.includes("pdf")) return <FileText className={className ?? "h-4 w-4 text-red-500"} />;
  return <File className={className ?? "h-4 w-4 text-muted-foreground"} />;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function AttachmentDialog({
  open,
  onOpenChange,
  onUpload,
  onInsertFromLibrary,
}: AttachmentDialogProps) {
  const [tab, setTab] = useState<Tab>("upload");
  const [file, setFile] = useState<File | null>(null);
  const [title, setTitle] = useState("");
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState("");

  // Library tab state
  const [libraryFiles, setLibraryFiles] = useState<AdminMediaFile[]>([]);
  const [libraryLoading, setLibraryLoading] = useState(false);
  const [libraryError, setLibraryError] = useState("");
  const [librarySearch, setLibrarySearch] = useState("");

  // Reset on open
  useEffect(() => {
    if (open) {
      setFile(null);
      setTitle("");
      setUploadError("");
      setTab("upload");
      setLibrarySearch("");
    }
  }, [open]);

  // Fetch library files when switching to library tab
  useEffect(() => {
    if (tab !== "library" || !open) return;
    setLibraryLoading(true);
    setLibraryError("");
    adminList<AdminPaginatedResponse<AdminMediaFile>>("admin/media-files", {
      type: "file",
      per_page: 30,
    })
      .then((res) => setLibraryFiles(res.data))
      .catch(() => setLibraryError("Gagal memuat daftar berkas."))
      .finally(() => setLibraryLoading(false));
  }, [tab, open]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0] ?? null;
    setFile(f);
    setUploadError("");
    if (f) {
      const base = f.name.replace(/\.[^.]+$/, "").replace(/[-_]/g, " ");
      setTitle((prev) => prev || base);
    }
  };

  const handleConfirm = async () => {
    if (!file) return;
    const ext = "." + file.name.split(".").pop()!.toLowerCase();
    if (!ALLOWED_EXTENSIONS.includes(ext)) {
      setUploadError(`Format tidak didukung: ${ext}`);
      return;
    }
    setUploading(true);
    try {
      await onUpload(file, title || file.name);
    } catch (err: unknown) {
      if (err instanceof Error) {
        const adminErr = err as { status?: number; message?: string };
        const msg = adminErr.message ?? "";
        const status = adminErr.status;
        if (status && msg) setUploadError(`(${status}) ${msg}`);
        else if (status) setUploadError(`Gagal mengunggah file (${status}).`);
        else if (msg) setUploadError(msg.length > 60 ? `${msg.slice(0, 57)}…` : msg);
        else setUploadError("Gagal mengunggah file.");
      } else {
        setUploadError("Gagal mengunggah file.");
      }
    } finally {
      setUploading(false);
    }
  };

  const handleLibraryInsert = (f: AdminMediaFile) => {
    if (!onInsertFromLibrary) return;
    onInsertFromLibrary(f);
    onOpenChange(false);
  };

  const filtered = libraryFiles.filter((f) =>
    f.original_name.toLowerCase().includes(librarySearch.toLowerCase())
  );

  const isPdf = file?.type === "application/pdf" || file?.name.toLowerCase().endsWith(".pdf");

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Sisipkan Lampiran</DialogTitle>
        </DialogHeader>

        {/* Tab switcher */}
        <div className="flex border-b">
          <button
            onClick={() => setTab("upload")}
            className={`flex-1 py-2 text-sm font-medium border-b-2 transition-colors ${
              tab === "upload"
                ? "border-primary text-primary"
                : "border-transparent text-muted-foreground hover:text-foreground"
            }`}
          >
            Unggah Baru
          </button>
          <button
            onClick={() => setTab("library")}
            className={`flex-1 py-2 text-sm font-medium border-b-2 transition-colors ${
              tab === "library"
                ? "border-primary text-primary"
                : "border-transparent text-muted-foreground hover:text-foreground"
            }`}
          >
            Perpustakaan
          </button>
        </div>

        {/* Upload tab */}
        {tab === "upload" && (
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
            {uploadError && <p className="text-sm text-destructive">{uploadError}</p>}
            {isPdf && (
              <p className="text-xs text-muted-foreground">
                PDF terdeteksi — Anda akan diminta memilih tampilan setelah mengunggah.
              </p>
            )}
          </div>
        )}

        {/* Library tab */}
        {tab === "library" && (
          <div className="py-4 space-y-3">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                className="pl-9"
                placeholder="Cari berkas..."
                value={librarySearch}
                onChange={(e) => setLibrarySearch(e.target.value)}
              />
            </div>

            {libraryLoading && (
              <div className="py-8 text-center text-sm text-muted-foreground">
                Memuat...
              </div>
            )}
            {libraryError && (
              <p className="text-sm text-destructive">{libraryError}</p>
            )}
            {!libraryLoading && !libraryError && filtered.length === 0 && (
              <div className="py-8 text-center text-sm text-muted-foreground">
                {librarySearch ? "Tidak ada berkas yang cocok." : "Belum ada berkas."}
              </div>
            )}
            {!libraryLoading && !libraryError && filtered.length > 0 && (
              <ul className="space-y-1 max-h-64 overflow-y-auto">
                {filtered.map((f) => (
                  <li key={f.id}>
                    <button
                      onClick={() => handleLibraryInsert(f)}
                      className="w-full flex items-center gap-3 p-2 rounded-lg hover:bg-muted transition-colors text-left"
                    >
                      <FileTypeIcon mimeType={f.mime_type ?? ""} className="h-4 w-4 shrink-0" />
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium truncate">
                          {f.original_name}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {formatBytes(f.size)} · {f.mime_type ?? ""}
                        </p>
                      </div>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        <DialogFooter>
          {tab === "upload" && (
            <>
              <Button variant="outline" onClick={() => onOpenChange(false)}>
                Batal
              </Button>
              <Button onClick={handleConfirm} disabled={!file || uploading}>
                {uploading ? "Mengunggah..." : "Lanjutkan"}
              </Button>
            </>
          )}
          {tab === "library" && (
            <Button variant="outline" onClick={() => onOpenChange(false)}>
              Tutup
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}