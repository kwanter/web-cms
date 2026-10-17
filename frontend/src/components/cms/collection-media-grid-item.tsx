"use client";

import { X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { formatBytes } from "@/lib/file-utils";

import type { AdminMediaFile } from "@/lib/cms-admin-types";

function getMediaIcon(file: AdminMediaFile): string {
  if (file.mime_type.startsWith("video/")) return "🎬";
  if (file.mime_type === "application/pdf") return "📄";
  return "📎";
}

interface CollectionMediaGridItemProps {
  file: AdminMediaFile;
  onRemove?: (mediaId: number) => void;
}

export function CollectionMediaGridItem({
  file,
  onRemove,
}: CollectionMediaGridItemProps) {
  return (
    <Card key={file.id} className="group relative overflow-hidden">
      <CardContent className="p-3">
        <div className="aspect-square rounded-md overflow-hidden bg-muted mb-2 flex items-center justify-center">
          {file.is_image ? (
            <img
              src={file.url}
              alt={file.alt_text || file.original_name}
              className="w-full h-full object-cover"
            />
          ) : (
            <span className="text-3xl">{getMediaIcon(file)}</span>
          )}
        </div>
        <p className="text-xs truncate font-medium">{file.original_name}</p>
        <p className="text-xs text-muted-foreground">{formatBytes(file.size)}</p>
        {onRemove && (
          <Button
            variant="ghost"
            size="icon"
            className="absolute top-1 right-1 h-7 w-7 opacity-0 group-hover:opacity-100 transition-opacity"
            onClick={() => onRemove(file.id)}
            aria-label="Hapus dari koleksi"
            title="Hapus dari koleksi"
          >
            <X className="h-4 w-4" />
          </Button>
        )}
      </CardContent>
    </Card>
  );
}
