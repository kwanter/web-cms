"use client";

import Image from "next/image";
import Link from "next/link";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardFooter } from "@/components/ui/card";
import { MEDIA_TYPE_LABELS, getGalleryThumbnailUrl } from "@/lib/gallery-utils";

import type { AdminGalleryItem } from "@/lib/cms-admin-types";

interface GalleryCardProps {
  item: AdminGalleryItem;
  onDelete: (item: AdminGalleryItem) => void;
}

export function GalleryCard({ item, onDelete }: GalleryCardProps) {
  const thumbnailUrl = getGalleryThumbnailUrl(item);

  return (
    <Card className="overflow-hidden group">
      <div className="aspect-video bg-muted relative overflow-hidden">
        {thumbnailUrl ? (
          item.media_type === "video_upload" ? (
            <video
              src={thumbnailUrl}
              className="w-full h-full object-cover"
              muted
              playsInline
              onMouseEnter={(e) => (e.currentTarget as HTMLVideoElement).play()}
              onMouseLeave={(e) => {
                const video = e.currentTarget as HTMLVideoElement;
                video.pause();
                video.currentTime = 0;
              }}
            />
          ) : (
            <Image
              src={thumbnailUrl}
              alt={item.title}
              fill
              className="object-cover transition-transform group-hover:scale-105"
              sizes="(max-width: 640px) 100vw, (max-width: 768px) 50vw, (max-width: 1024px) 33vw, 25vw"
            />
          )
        ) : (
          <div className="w-full h-full flex items-center justify-center">
            <svg
              className="w-10 h-10 text-muted-foreground"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={1.5}
                d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z"
              />
            </svg>
          </div>
        )}

        {/* Overlay with actions */}
        <div className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-2">
          <Link href={`/cms/dashboard/gallery/${item.id}/edit`}>
            <Button variant="secondary" size="sm">
              Edit
            </Button>
          </Link>
          <Button
            variant="destructive"
            size="sm"
            onClick={() => onDelete(item)}
          >
            Hapus
          </Button>
        </div>

        {/* Media type badge */}
        <Badge
          className="absolute top-2 left-2"
          variant="secondary"
        >
          {MEDIA_TYPE_LABELS[item.media_type]}
        </Badge>

        {/* Status badge */}
        {!item.is_active && (
          <Badge
            className="absolute top-2 right-2"
            variant="destructive"
          >
            Nonaktif
          </Badge>
        )}
      </div>

      <CardFooter className="pt-3 pb-3">
        <div className="w-full min-w-0">
          <p className="font-medium truncate">{item.title}</p>
          {item.description && (
            <p className="text-xs text-muted-foreground truncate mt-0.5">
              {item.description}
            </p>
          )}
        </div>
      </CardFooter>
    </Card>
  );
}
