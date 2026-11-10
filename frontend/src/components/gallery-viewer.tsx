"use client";

import Image from "next/image";
import Link from "next/link";
import { useState } from "react";

import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { safeRemoteUrl } from "@/lib/cms-mappers/shared";
import { pageHref } from "@/lib/public-page";

import type { GalleryCounts, GalleryItemCard, GalleryType } from "@/lib/cms-types";

const TABS: { key: GalleryType; label: string }[] = [
  { key: "all", label: "Semua" },
  { key: "photo", label: "Foto" },
  { key: "video", label: "Video" },
];

/** Stable identity for a gallery video across payload refreshes. */
function videoKey(item: GalleryItemCard): string {
  return `${item.mediaType}|${item.title}|${item.videoSrc ?? ""}`;
}

const EMPTY_COPY: Record<GalleryType, string> = {
  all: "Belum ada foto atau video dalam galeri.",
  photo: "Belum ada foto dalam galeri.",
  video: "Belum ada video dalam galeri.",
};

/**
 * The tabs are links, not client state: the gallery is paginated, so filtering
 * a single page's slice both lied about the collection ("no photos" meant "none
 * on this page") and counted only what happened to be in that slice. The server
 * narrows the collection and reports the counts.
 */
export function GalleryViewer({
  items,
  activeType,
  counts,
  basePath = "/galeri",
}: {
  items: GalleryItemCard[];
  activeType: GalleryType;
  counts: GalleryCounts;
  basePath?: string;
}) {
  // Remember the video's identity, not the object: a snapshot kept playing the
  // old source after the page's payload changed. Deriving it each render means
  // a video that leaves the collection closes the dialog by itself.
  const [activeVideoKey, setActiveVideoKey] = useState<string | null>(null);
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const activeVideo =
    activeVideoKey === null
      ? null
      : (items.find((item) => videoKey(item) === activeVideoKey) ?? null);
  const videoSrc = activeVideo?.videoSrc ?? "";
  // Keyed by source so a replaced video never inherits the previous failure.
  const videoFailed = failedSrc !== null && failedSrc === videoSrc;

  function openVideo(item: GalleryItemCard) {
    if (!item.videoSrc) return;
    setActiveVideoKey(videoKey(item));
  }

  function closeVideo() {
    setActiveVideoKey(null);
    setFailedSrc(null);
  }

  return (
    <div className="gallery-viewer">
      <nav className="gallery-tabs" aria-label="Saring galeri">
        {TABS.map((tab) => {
          const isActive = tab.key === activeType;

          return (
            <Link
              key={tab.key}
              href={pageHref(basePath, 1, { type: tab.key === "all" ? undefined : tab.key })}
              aria-current={isActive ? "page" : undefined}
              className={`gallery-tab${isActive ? " gallery-tab--active" : ""}`}
            >
              {tab.label}
              <span className="gallery-tab__count">{counts[tab.key]}</span>
            </Link>
          );
        })}
      </nav>

      {items.length === 0 ? (
        <p className="gallery-empty">{EMPTY_COPY[activeType]}</p>
      ) : (
        <div className="gallery-grid">
          {items.map((item, index) => (
            <GalleryCard
              key={`${item.mediaType}-${index}-${item.title}`}
              item={item}
              onPlay={openVideo}
            />
          ))}
        </div>
      )}

      <Dialog
        open={activeVideo !== null}
        onOpenChange={(open) => {
          if (!open) closeVideo();
        }}
      >
        <DialogContent className="max-w-4xl p-0 overflow-hidden">
          {activeVideo && videoSrc && (
            <>
              <DialogTitle className="sr-only">{activeVideo.title}</DialogTitle>
              <video
                src={videoSrc}
                controls
                autoPlay
                preload="metadata"
                aria-label={activeVideo.title}
                className="aspect-video w-full"
                onError={() => setFailedSrc(videoSrc)}
              />
              {videoFailed && <p role="alert">Video tidak dapat diputar.</p>}
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function GalleryCard({
  item,
  onPlay,
}: {
  item: GalleryItemCard;
  onPlay: (item: GalleryItemCard) => void;
}) {
  if (item.mediaType === "video_upload") {
    const videoSrc = item.videoSrc ? safeRemoteUrl(item.videoSrc) : null;

    return (
      <button
        type="button"
        className="gallery-card"
        aria-label={`Putar video: ${item.title}`}
        onClick={() => videoSrc && onPlay({ ...item, videoSrc })}
        disabled={!videoSrc}
      >
        <Image src={item.image} alt={item.title} fill sizes="(max-width: 768px) 50vw, 25vw" />
        <span className="gallery-card__play" aria-hidden="true">
          <svg width="48" height="48" viewBox="0 0 48 48" fill="none">
            <circle cx="24" cy="24" r="24" fill="rgba(0,0,0,0.55)" />
            <path d="M20 15l16 9-16 9V15z" fill="#fff" />
          </svg>
        </span>
        <span className="gallery-card__label">{item.title}</span>
      </button>
    );
  }

  const href = item.embedUrl ?? undefined;

  return (
    <a
      href={href}
      target={href ? "_blank" : undefined}
      rel={href ? "noreferrer" : undefined}
      className="gallery-card"
    >
      <Image src={item.image} alt={item.title} fill sizes="(max-width: 768px) 50vw, 25vw" />
      {item.mediaType === "youtube_embed" && (
        <span className="gallery-card__play" aria-hidden="true">
          <svg width="48" height="48" viewBox="0 0 48 48" fill="none">
            <circle cx="24" cy="24" r="24" fill="rgba(0,0,0,0.55)" />
            <path d="M20 15l16 9-16 9V15z" fill="#fff" />
          </svg>
        </span>
      )}
      <span className="gallery-card__label">{item.title}</span>
    </a>
  );
}
