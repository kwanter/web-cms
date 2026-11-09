"use client";

import Image from "next/image";
import Link from "next/link";
import { useCallback, useState } from "react";

import { useHomepageSliderPlayback } from "@/components/public/use-homepage-slider-playback";

import type { QuickLink } from "@/lib/cms-types";

function isExternalHref(href: string) {
  return href.startsWith("http://") || href.startsWith("https://");
}

const ROTATION_MS = 4800;

export function InnovationBannerSlider({ items }: { items: QuickLink[] }) {
  const [selectedIndex, setSelectedIndex] = useState(0);
  const activeIndex = items.length <= 0 ? 0 : selectedIndex % items.length;

  // Same governor as the main homepage slider: one interval, and only while
  // the document is visible, motion is allowed, and nothing is hovered,
  // focused, or explicitly paused.
  const advance = useCallback(() => {
    setSelectedIndex((current) => (items.length <= 0 ? 0 : (current + 1) % items.length));
  }, [items.length]);
  const playback = useHomepageSliderPlayback({
    enabled: true,
    intervalMs: ROTATION_MS,
    count: items.length,
    onAdvance: advance,
  });

  // Manual navigation takes control: the operator chose a banner, so autoplay
  // stops until it is resumed explicitly.
  const select = (index: number) => {
    setSelectedIndex(index);
    playback.markManualNavigation();
  };
  const goNext = () => select(items.length <= 0 ? 0 : (activeIndex + 1) % items.length);
  const goPrevious = () =>
    select(items.length <= 0 ? 0 : activeIndex === 0 ? items.length - 1 : activeIndex - 1);

  const active = items[activeIndex];

  if (!active) {
    return <p className="plain-text">Banner inovasi akan tampil saat aplikasi sidebar tersedia.</p>;
  }

  const content = (
    <>
      <div className="innovation-banner__media">
        <Image src={active.image} alt={active.title} fill sizes="(max-width: 900px) 100vw, 30vw" />
      </div>
      <div className="innovation-banner__overlay">
        {active.badge && active.badge !== "Inovasi Internal" ? <span className="pill">{active.badge}</span> : null}
        <h3>{active.title}</h3>
        {active.description ? <p>{active.description}</p> : null}
      </div>
    </>
  );

  return (
    <div className="innovation-slider" {...playback.sectionHandlers}>
      <div className="innovation-slider__header">
        {items.length > 1 ? (
          <div className="carousel-actions">
            <button type="button" className="carousel-arrow" onClick={goPrevious} aria-label="Banner sebelumnya">
              Sebelumnya
            </button>
            <button type="button" className="carousel-arrow" onClick={goNext} aria-label="Banner berikutnya">
              Berikutnya
            </button>
            {playback.canPauseResume ? (
              <button
                type="button"
                className="carousel-arrow"
                aria-label={
                  playback.explicitlyPaused ? "Lanjut putar otomatis" : "Jeda putar otomatis"
                }
                onClick={playback.explicitlyPaused ? playback.resume : playback.pause}
              >
                {playback.explicitlyPaused ? "Lanjut" : "Jeda"}
              </button>
            ) : null}
          </div>
        ) : null}
      </div>

      {isExternalHref(active.href) || active.target === "_blank" ? (
        <a
          href={active.href}
          target={active.target ?? "_blank"}
          rel="noopener noreferrer"
          className="innovation-banner"
        >
          {content}
        </a>
      ) : (
        <Link href={active.href} className="innovation-banner">
          {content}
        </Link>
      )}

      <div className="carousel-dots">
        {items.map((item, index) => (
          <button
            key={`${item.title}-${item.href}`}
            type="button"
            className={index === activeIndex ? "carousel-dot carousel-dot--active" : "carousel-dot"}
            aria-label={`Pilih ${item.title}`}
            onClick={() => select(index)}
          />
        ))}
      </div>
    </div>
  );
}
