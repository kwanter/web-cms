"use client";

import { useState, useLayoutEffect } from "react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardFooter, CardHeader } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import {
  restoreMediaFile,
  restoreGalleryItem,
} from "@/lib/cms-admin-client";

import type { AdminMediaFile, AdminGalleryItem } from "@/lib/cms-admin-types";

export type TrashItemSource = { type: "media_file"; data: AdminMediaFile } | { type: "gallery_item"; data: AdminGalleryItem };

interface TrashCardProps {
  item: TrashItemSource;
  selected: boolean;
  onSelect: () => void;
  onRestore?: () => void;
  /** Opens the permanent-delete confirmation for this item alone. Omitted for roles without purge rights. */
  onRequestDelete?: () => void;
  /** Whether the selection checkbox renders (permanent delete is admin_it-only). */
  selectable?: boolean;
}


function isImage(item: TrashItemSource): boolean {
  if (item.type === "media_file") {
    return Boolean(item.data.is_image);
  }
  return item.data.media_type === "image";
}

function isVideo(item: TrashItemSource): boolean {
  if (item.type === "media_file") {
    return Boolean(item.data.is_video);
  }
  return item.data.media_type === "video_upload";
}

function isPdf(item: TrashItemSource): boolean {
  if (item.type === "media_file") {
    return Boolean(item.data.is_pdf);
  }
  return item.data.mime_type === "application/pdf";
}

function getUrl(item: TrashItemSource): string {
  if (item.type === "media_file") {
    return item.data.url;
  }
  return item.data.url || "";
}

export function trashItemName(item: TrashItemSource): string {
  if (item.type === "media_file") {
    return item.data.original_name;
  }
  return item.data.title;
}

function getSize(item: TrashItemSource): string | null {
  const size = item.data.size;
  if (!size) return null;
  const units = ["B", "KB", "MB", "GB"];
  let value = size;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit++;
  }
  return `${value.toFixed(1)} ${units[unit]}`;
}

function getTrashExpiresAt(item: TrashItemSource): string | null {
  const data = item.data as { trash_expires_at?: string | null };
  return data.trash_expires_at ?? null;
}

export function TrashCard({
  item,
  selected,
  onSelect,
  onRestore,
  onRequestDelete,
  selectable = true,
}: TrashCardProps) {
  const [isRestoring, setIsRestoring] = useState(false);
  const trashExpiresAt = getTrashExpiresAt(item);
  const [daysUntilExpiry, setDaysUntilExpiry] = useState<number | null>(null);
  // Compute days until expiry in an effect so Date.now() does not run during render.
  // Init: compute sync on first render via useLayoutEffect to avoid flash.
  useLayoutEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- relative timestamp must be computed outside render.
    setDaysUntilExpiry(
      trashExpiresAt
        ? Math.floor((new Date(trashExpiresAt).getTime() - Date.now()) / (1000 * 60 * 60 * 24))
        : null
    );
  }, [trashExpiresAt]);
  const isExpiringSoon = daysUntilExpiry !== null && daysUntilExpiry <= 7;

  const handleRestore = async () => {
    setIsRestoring(true);
    try {
      if (item.type === "media_file") {
        await restoreMediaFile(item.data.id);
        toast.success("Berkas dipulihkan");
      } else {
        await restoreGalleryItem(item.data.id);
        toast.success("Item galeri dipulihkan");
      }
      onRestore?.();
    } catch {
      toast.error("Gagal memulihkan");
      setIsRestoring(false);
    }
  };

  const name = trashItemName(item);
  const url = getUrl(item);
  const size = getSize(item);

  return (
    <Card className={`trash-card ${selected ? "ring-2 ring-primary" : ""}`}>
      <CardHeader className="relative p-4">
        {selectable && (
          <Checkbox
            checked={selected}
            onCheckedChange={onSelect}
            className="absolute top-2 left-2 z-10"
          />
        )}
        {item.type === "gallery_item" && (
          <Badge variant="outline" className="absolute top-2 right-2 text-xs">
            Galeri
          </Badge>
        )}

        <div className="flex justify-center items-center h-40 bg-muted rounded">
          {isImage(item) && url ? (
            <img
              src={url}
              alt={name}
              className="max-h-full max-w-full object-contain"
            />
          ) : isPdf(item) ? (
            <div className="flex flex-col items-center text-muted-foreground">
              <svg className="w-12 h-12" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M7 21h10a2 2 0 002-2V9.414a1 1 0 00-.293-.707l-5.414-5.414A1 1 0 0012.586 3H7a2 2 0 00-2 2v14a2 2 0 002 2z" />
              </svg>
              <span className="text-xs mt-1">PDF</span>
            </div>
          ) : isVideo(item) ? (
            <div className="flex flex-col items-center text-muted-foreground">
              <svg className="w-12 h-12" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M15 10l4.553-2.069A1 1 0 0121 8.87v6.26a1 1 0 01-1.447.895L15 14M3 8a2 2 0 012-2h8a2 2 0 012 2v8a2 2 0 01-2 2H5a2 2 0 01-2-2V8z" />
              </svg>
              <span className="text-xs mt-1">Video</span>
            </div>
          ) : (
            <svg className="w-12 h-12 text-muted-foreground" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M7 21h10a2 2 0 002-2V9.414a1 1 0 00-.293-.707l-5.414-5.414A1 1 0 0012.586 3H7a2 2 0 00-2 2v14a2 2 0 002 2z" />
            </svg>
          )}
        </div>
      </CardHeader>

      <CardContent className="p-3 space-y-1">
        <p className="text-sm font-medium truncate" title={name}>
          {name}
        </p>
        {size && (
          <p className="text-xs text-muted-foreground">{size}</p>
        )}
        {isExpiringSoon && daysUntilExpiry !== null && (
          <Badge variant="destructive" className="text-xs">
            Kadaluarsa dalam {Math.ceil(daysUntilExpiry)} hari
          </Badge>
        )}
      </CardContent>

      <CardFooter className="flex flex-col gap-2 p-3 pt-0">
        <Button
          variant="outline"
          size="sm"
          className="w-full"
          onClick={handleRestore}
          disabled={isRestoring}
        >
          {isRestoring ? "Memulihkan..." : "Pulihkan"}
        </Button>
        {onRequestDelete && (
          <Button
            variant="outline"
            size="sm"
            className="w-full border-destructive/40 text-destructive hover:bg-destructive/10 hover:text-destructive"
            onClick={onRequestDelete}
            disabled={isRestoring}
          >
            Hapus Selamanya
          </Button>
        )}
      </CardFooter>
    </Card>
  );
}
