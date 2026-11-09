"use client";

import Image from "next/image";
import Link from "next/link";
import { useCallback, useState } from "react";

import { useHomepageSliderPlayback } from "@/components/public/use-homepage-slider-playback";

import type { QuickLink } from "@/lib/cms-types";

function isExternalHref(href: string) {
  return href.startsWith("http://") || href.startsWith("https://");
}

function ActionLink({
  item,
  className,
  children,
}: {
  item: QuickLink;
  className: string;
  children: React.ReactNode;
}) {
  if (isExternalHref(item.href) || item.target === "_blank") {
    return (
      <a href={item.href} target={item.target ?? "_blank"} rel="noopener noreferrer" className={className}>
        {children}
      </a>
    );
  }

  return (
    <Link href={item.href} className={className}>
      {children}
    </Link>
  );
}

const ROTATION_MS = 5500;

export function ApplicationCarousel({ items }: { items: QuickLink[] }) {
  const [selectedIndex, setSelectedIndex] = useState(0);
  const activeIndex = items.length <= 0 ? 0 : selectedIndex % items.length;

  // Same governed interval as the homepage slider; see useRotatingIndex for why
  // autoplay is not part of the index helper.
  const advance = useCallback(() => {
    setSelectedIndex((current) => (items.length <= 0 ? 0 : (current + 1) % items.length));
  }, [items.length]);
  const playback = useHomepageSliderPlayback({
    enabled: true,
    intervalMs: ROTATION_MS,
    count: items.length,
    onAdvance: advance,
  });

  const select = (index: number) => {
    setSelectedIndex(index);
    playback.markManualNavigation();
  };
  const goNext = () => select(items.length <= 0 ? 0 : (activeIndex + 1) % items.length);
  const goPrevious = () =>
    select(items.length <= 0 ? 0 : activeIndex === 0 ? items.length - 1 : activeIndex - 1);

  const active = items[activeIndex];

  if (!active) {
    return <p className="plain-text">Aplikasi unggulan akan muncul setelah diaktifkan pada CMS.</p>;
  }

  return (
    <div className="spotlight-carousel" {...playback.sectionHandlers}>
      <div className="spotlight-carousel__header">
        <div className="carousel-actions">
          <button type="button" className="carousel-arrow" onClick={goPrevious} aria-label="Slide sebelumnya">
            Sebelumnya
          </button>
          <button type="button" className="carousel-arrow" onClick={goNext} aria-label="Slide berikutnya">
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
      </div>

      <div className="spotlight-carousel__body">
        <div className="spotlight-carousel__media">
          <Image src={active.image} alt={active.title} fill sizes="(max-width: 900px) 100vw, 50vw" />
        </div>
        <div className="spotlight-carousel__content">
          <h3>{active.title}</h3>
          <p>{active.description}</p>
          {active.meta ? <span>{active.meta}</span> : null}
          <ActionLink item={active} className="button button--primary">
            Buka layanan
          </ActionLink>
        </div>
      </div>

      <div className="carousel-dots" aria-label="Daftar aplikasi">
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
