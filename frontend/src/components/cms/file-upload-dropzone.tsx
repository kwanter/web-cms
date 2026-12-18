"use client";

import { UploadCloud } from "lucide-react";

interface FileUploadDropzoneProps {
  isDragging: boolean;
  onDrop: (e: React.DragEvent) => void;
  onDragOver: (e: React.DragEvent) => void;
  onDragLeave: () => void;
  onFileInput: (e: React.ChangeEvent<HTMLInputElement>) => void;
}

export function FileUploadDropzone({
  isDragging,
  onDrop,
  onDragOver,
  onDragLeave,
  onFileInput,
}: FileUploadDropzoneProps) {
  return (
    <div
      className={`
        relative flex flex-col items-center justify-center
        rounded-xl border-2 border-dashed transition-all duration-200 cursor-pointer
        ${isDragging
          ? "border-primary bg-primary/5 ring-2 ring-primary/20"
          : "border-muted-foreground/30 hover:border-primary/50 hover:bg-muted/50"
        }
      `}
      onDrop={onDrop}
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
    >
      <input
        type="file"
        id="file-input"
        multiple
        onChange={onFileInput}
        className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10"
      />
      <div className="flex flex-col items-center gap-3 py-12 px-6 pointer-events-none">
        <div
          className={`
            flex h-14 w-14 items-center justify-center rounded-full
            transition-colors duration-200
            ${isDragging ? "bg-primary/10 text-primary" : "bg-muted text-muted-foreground"}
          `}
        >
          <UploadCloud className="h-7 w-7" />
        </div>
        <div className="text-center space-y-1">
          <p className="text-sm font-medium text-foreground">
            {isDragging ? "Lepaskan berkas di sini" : "Seret berkas ke sini atau klik untuk memilih"}
          </p>
          <p className="text-xs text-muted-foreground">
            Maksimal 100 MB per berkas
          </p>
        </div>
      </div>
    </div>
  );
}