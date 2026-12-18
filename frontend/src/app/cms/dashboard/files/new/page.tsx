"use client";

import {
  UploadCloud,
  Image as ImageIcon,
  Video,
  FileText,
  File,
  ArrowLeft,
  CheckCircle,
  XCircle,
  X,
  Loader2,
} from "lucide-react";
import Link from "next/link";
import { useState, useCallback, useRef } from "react";

import { FileUploadDropzone } from "@/components/cms/file-upload-dropzone";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Separator } from "@/components/ui/separator";
import { useObjectUrlPool } from "@/hooks/use-object-url-pool";
import { uploadMediaFile } from "@/lib/cms-admin-client";

type FileItem = {
  id: number;
  file: File;
  progress: number;
  error?: string;
  completed?: boolean;
  /** Display-only object URL for image picks, minted by the preview pool. */
  preview?: string | null;
};

function FileIcon({ type }: { type: string }) {
  if (type.startsWith("image/")) return <ImageIcon className="h-4 w-4 text-blue-500" />;
  if (type.startsWith("video/")) return <Video className="h-4 w-4 text-purple-500" />;
  if (type.startsWith("application/pdf")) return <FileText className="h-4 w-4 text-red-500" />;
  return <File className="h-4 w-4 text-muted-foreground" />;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export default function NewFilePage() {
  const [isDragging, setIsDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [files, setFiles] = useState<FileItem[]>([]);
  const nextItemId = useRef(0);
  const activeItemIds = useRef(new Set<number>());
  // Picks are previewed from local object URLs before their request resolves;
  // unmounting releases every preview that is still live.
  const { create: createObjectUrl, revoke: revokeObjectUrl } = useObjectUrlPool();

  const toFileItem = useCallback(
    (file: File): FileItem => {
      const id = nextItemId.current++;
      activeItemIds.current.add(id);
      return {
        id,
        file,
        progress: 0,
        preview: file.type.startsWith("image/") ? createObjectUrl(file) : null,
      };
    },
    [createObjectUrl],
  );

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      setIsDragging(false);
      const droppedFiles = Array.from(e.dataTransfer.files);
      // Mint previews before the updater: React re-invokes updaters in
      // StrictMode, and a mint inside one would burn an extra object URL.
      const items = droppedFiles.map(toFileItem);
      setFiles((prev) => [...prev, ...items]);
    },
    [toFileItem],
  );

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  }, []);

  const handleDragLeave = useCallback(() => {
    setIsDragging(false);
  }, []);

  const handleFileInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFiles = Array.from(e.target.files || []);
    // Same rule as the drop path: one mint per pick, outside the updater.
    const items = selectedFiles.map(toFileItem);
    setFiles((prev) => [...prev, ...items]);
  };

  const removeFile = (removed: FileItem) => {
    // Revoke outside the state updater so the updater stays pure.
    activeItemIds.current.delete(removed.id);
    revokeObjectUrl(removed.preview);
    setFiles((prev) => prev.filter((item) => item.id !== removed.id));
  };

  const uploadFile = async ({ file, id }: FileItem) => {
    try {
      setFiles((prev) =>
        prev.map((item) => (item.id === id ? { ...item, progress: 5 } : item))
      );
      await uploadMediaFile(file, {
        onProgress: (progress) => {
          if (!activeItemIds.current.has(id)) return;
          setFiles((prev) =>
            prev.map((item) => (item.id === id ? { ...item, progress } : item))
          );
        },
      });
      if (!activeItemIds.current.has(id)) return;
      setFiles((prev) =>
        prev.map((item) => (item.id === id ? { ...item, progress: 100, completed: true } : item))
      );
    } catch (caught) {
      if (!activeItemIds.current.has(id)) return;
      const message =
        caught instanceof Error && caught.message ? caught.message : "Gagal mengunggah";
      setFiles((prev) =>
        prev.map((item) =>
          item.id === id ? { ...item, error: message, progress: 0 } : item
        )
      );
    }
  };

  const uploadAll = async () => {
    setUploading(true);
    for (const item of files) {
      // The batch is a snapshot; deleted waiting picks must not start a request.
      if (activeItemIds.current.has(item.id) && !item.error && !item.completed) {
        await uploadFile(item);
      }
    }
    setUploading(false);
  };

  const clearCompleted = () => {
    files.forEach((item) => {
      if (item.completed || item.error) {
        activeItemIds.current.delete(item.id);
        revokeObjectUrl(item.preview);
      }
    });
    setFiles((prev) => prev.filter((f) => !f.completed && !f.error));
  };

  return (
    <div className="space-y-6 max-w-2xl">
      {/* Header */}
      <div className="flex items-center gap-4">
        <Button variant="outline" size="sm" asChild>
          <Link href="/cms/dashboard/files">
            <ArrowLeft className="h-4 w-4 mr-2" />
            Kembali
          </Link>
        </Button>
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Unggah Berkas</h1>
          <p className="text-sm text-muted-foreground">
            Pilih atau seret berkas untuk diunggah ke server
          </p>
        </div>
      </div>

      {/* Dropzone */}
      <Card>
        <CardContent className="p-4">
          <FileUploadDropzone
            isDragging={isDragging}
            onDrop={handleDrop}
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onFileInput={handleFileInput}
          />
        </CardContent>
      </Card>

      {/* File list */}
      {files.length > 0 && (
        <Card>
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between">
              <CardTitle className="text-base font-semibold">
                {files.length} Berkas
              </CardTitle>
              <div className="flex gap-2">
                {files.some((f) => f.completed || f.error) && (
                  <Button variant="ghost" size="sm" onClick={clearCompleted}>
                    Bersihkan
                  </Button>
                )}
                <Button
                  size="sm"
                  onClick={uploadAll}
                  disabled={uploading || files.every((f) => f.completed || f.error)}
                >
                  {uploading ? (
                    <>
                      <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                      Mengunggah...
                    </>
                  ) : (
                    <>
                      <UploadCloud className="h-4 w-4 mr-2" />
                      Unggah Semua
                    </>
                  )}
                </Button>
              </div>
            </div>
          </CardHeader>
          <Separator />
          <CardContent className="pt-4 pb-4">
            <ul className="space-y-2">
              {files.map((item) => (
                <li
                  key={item.id}
                  className={`
                    flex items-center gap-3 p-3 rounded-lg border transition-colors
                    ${item.error ? "border-destructive/50 bg-destructive/5" : "border-border"}
                  `}
                >
                  {item.preview ? (
                    <img
                      src={item.preview}
                      alt=""
                      className="h-10 w-10 shrink-0 rounded object-cover"
                    />
                  ) : (
                    <FileIcon type={item.file.type} />
                  )}
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium truncate">{item.file.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {formatBytes(item.file.size)}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {item.completed && (
                      <Badge variant="default" className="gap-1 text-xs">
                        <CheckCircle className="h-3 w-3" />
                        Selesai
                      </Badge>
                    )}
                    {item.error && (
                      <Badge variant="destructive" className="gap-1 text-xs">
                        <XCircle className="h-3 w-3" />
                        {item.error}
                      </Badge>
                    )}
                    {item.progress > 0 && !item.completed && !item.error && (
                      <Progress value={item.progress} className="w-20 h-2" />
                    )}
                    {!item.completed && !item.error && (
                      <button
                        onClick={() => removeFile(item)}
                        aria-label="Hapus berkas"
                        className="text-muted-foreground hover:text-destructive transition-colors"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
