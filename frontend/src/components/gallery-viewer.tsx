"use client";

import Image from "next/image";
import { useState } from "react";

import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { safeRemoteUrl } from "@/lib/cms-mappers/shared";

import type { GalleryItemCard } from "@/lib/cms-types";

type TabKey = "all" | "photo" | "video";

const TABS: { key: TabKey; label: string }[] = [
  { key: "all", label: "Semua" },
  { key: "photo", label: "Foto" },
  { key: "video", label: "Video" },
];

function isVideo(item: GalleryItemCard) {
  return item.mediaType === "video_upload" || item.mediaType === "youtube_embed";
}

export function GalleryViewer({ items }: { items: GalleryItemCard[] }) {
  const [activeTab, setActiveTab] = useState<TabKey>("all");
  const [activeVideo, setActiveVideo] = useState<GalleryItemCard | null>(null);
  const [videoFailed, setVideoFailed] = useState(false);

  const filtered =
    activeTab === "all"
      ? items
      : activeTab === "photo"
        ? items.filter((i) => !isVideo(i))
        : items.filter(isVideo);

  const counts = {
    all: items.length,
    photo: items.filter((i) => !isVideo(i)).length,
    video: items.filter(isVideo).length,
  };

  function openVideo(item: GalleryItemCard) {
    if (!item.videoSrc) return;
    setVideoFailed(false);
    setActiveVideo(item);
  }

  function closeVideo() {
    setActiveVideo(null);
    setVideoFailed(false);
  }

  const videoSrc = activeVideo?.videoSrc ?? "";

  return (
    <div className="gallery-viewer">
      <div className="gallery-tabs" role="tablist">
        {TABS.map((tab) => (
          <button
            key={tab.key}
            role="tab"
            aria-selected={activeTab === tab.key}
            className={`gallery-tab${activeTab === tab.key ? " gallery-tab--active" : ""}`}
            onClick={() => setActiveTab(tab.key)}
          >
            {tab.label}
            <span className="gallery-tab__count">{counts[tab.key]}</span>
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <p className="gallery-empty">
          {activeTab === "photo"
            ? "Belum ada foto dalam galeri."
            : "Belum ada video dalam galeri."}
        </p>
      ) : (
        <div className="gallery-grid">
          {filtered.map((item, index) => (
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
                onError={() => setVideoFailed(true)}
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
