"use client";

import Image from "next/image";
import Link from "next/link";
import { useCallback, useMemo, useState } from "react";

import { useHomepageSliderPlayback } from "@/components/public/use-homepage-slider-playback";

import styles from "./homepage-slider.module.css";

import type { HomepageSliderSection } from "@/lib/cms-types";

/**
 * Public homepage information slider. Packet 3C adds governed autoplay: the
 * playback hook owns timers, hover/focus/visibility blockers, and both
 * reduced-motion preferences, so automatic rotation never moves focus and
 * never announces itself. Manual navigation pauses autoplay until the
 * explicit Resume control is used. Only the active slide exists in the DOM,
 * so hidden links can never receive focus and screen readers never see
 * repeated inactive content. Zero slides render nothing; one slide renders
 * without controls or timers; two or more render wrapping previous/next
 * buttons plus per-slide indicators. Titles and descriptions render through
 * JSX default escaping — never injected HTML.
 */
export function HomepageSlider({ section }: { section?: HomepageSliderSection | null }) {
  const items = useMemo(() => section?.items ?? [], [section]);
  const [activeId, setActiveId] = useState<number | null>(items[0]?.id ?? null);
  const [announcing, setAnnouncing] = useState(false);

  // Drop the remembered identity while the collection is empty so a later
  // refetch starts from the first slide instead of resurrecting a stale one.
  if (items.length === 0 && (activeId !== null || announcing)) {
    setActiveId(null);
    setAnnouncing(false);
  }

  // Automatic advance: resolves the next surviving identity against the
  // current collection and stays silent — rotations never announce and never
  // pause explicitly (the playback governor keeps its own state).
  const advance = useCallback(() => {
    setActiveId((current) => {
      const matched = items.findIndex((item) => item.id === current);
      const index = matched >= 0 ? matched : 0;
      const next = items[(index + 1) % items.length];
      return next ? next.id : current;
    });
    setAnnouncing(false);
  }, [items]);

  const playback = useHomepageSliderPlayback({
    enabled: section?.autoplay ?? false,
    intervalMs: section?.intervalMs ?? 0,
    count: items.length,
    onAdvance: advance,
  });

  if (items.length === 0) return null;

  const matchedIndex = items.findIndex((item) => item.id === activeId);
  const activeIndex = matchedIndex >= 0 ? matchedIndex : 0;
  const active = items[activeIndex]!;
  const total = items.length;
  const position = activeIndex + 1;

  const select = (id: number) => {
    setActiveId(id);
    setAnnouncing(true);
    playback.markManualNavigation();
  };

  const step = (offset: number) => {
    const target = items[(activeIndex + offset + total) % total];
    if (target) select(target.id);
  };

  return (
    <section
      className={styles.slider}
      role="region"
      aria-roledescription="karosel"
      aria-label="Informasi beranda"
      {...playback.sectionHandlers}
    >
      <div className={styles.frame}>
        <figure className={styles.slide}>
          <div className={styles.media}>
            <Image
              src={active.imageUrl}
              alt={active.imageAlt}
              fill
              loading="lazy"
              sizes="(max-width: 1424px) calc(100vw - 32px), 1392px"
              className={styles.image}
            />
          </div>
          <div className={styles.panel}>
            <h2 className={styles.title}>{active.title}</h2>
            <p className={styles.description}>{active.description}</p>
            {active.buttonLabel && active.buttonUrl ? (
              <Link href={active.buttonUrl} className={styles.cta}>
                {active.buttonLabel}
              </Link>
            ) : null}
          </div>
        </figure>
        {total >= 2 ? (
          <div className={styles.controls}>
            <button type="button" className={styles.step} onClick={() => step(-1)}>
              Sebelumnya
            </button>
            <div className={styles.indicators}>
              {items.map((item, index) => (
                <button
                  key={item.id}
                  type="button"
                  className={index === activeIndex ? `${styles.dot} ${styles.dotActive}` : styles.dot}
                  aria-label={`Slide ${index + 1} dari ${total}`}
                  aria-current={index === activeIndex ? true : undefined}
                  onClick={() => select(item.id)}
                />
              ))}
            </div>
            <button type="button" className={styles.step} onClick={() => step(1)}>
              Berikutnya
            </button>
            {playback.canPauseResume ? (
              <button
                type="button"
                className={styles.step}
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
        <p className={styles.status} role="status">
          {announcing ? `Slide ${position} dari ${total}: ${active.title}` : ""}
        </p>
      </div>
    </section>
  );
}
