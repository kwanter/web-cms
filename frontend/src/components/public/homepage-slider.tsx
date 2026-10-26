"use client";

import Image from "next/image";
import Link from "next/link";
import { useState } from "react";

import styles from "./homepage-slider.module.css";

import type { HomepageSliderSection } from "@/lib/cms-types";

/**
 * Public homepage information slider (Packet 2C): manual navigation only.
 * Autoplay, timers, and pause controls stay in Slice 3 and must not appear
 * here. Only the active slide exists in the DOM, so hidden links can never
 * receive focus and screen readers never see repeated inactive content.
 * Zero slides render nothing; one slide renders without controls; two or
 * more render wrapping previous/next buttons plus per-slide indicators.
 * Titles and descriptions render through JSX default escaping — never
 * injected HTML.
 */
export function HomepageSlider({ section }: { section?: HomepageSliderSection | null }) {
  const items = section?.items ?? [];
  const [activeId, setActiveId] = useState<number | null>(items[0]?.id ?? null);
  const [announcing, setAnnouncing] = useState(false);

  // Drop the remembered identity while the collection is empty so a later
  // refetch starts from the first slide instead of resurrecting a stale one.
  if (items.length === 0 && (activeId !== null || announcing)) {
    setActiveId(null);
    setAnnouncing(false);
  }

  if (items.length === 0) return null;

  const matchedIndex = items.findIndex((item) => item.id === activeId);
  const activeIndex = matchedIndex >= 0 ? matchedIndex : 0;
  const active = items[activeIndex]!;
  const total = items.length;
  const position = activeIndex + 1;

  const select = (id: number) => {
    setActiveId(id);
    setAnnouncing(true);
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
          </div>
        ) : null}
        <p className={styles.status} role="status">
          {announcing ? `Slide ${position} dari ${total}: ${active.title}` : ""}
        </p>
      </div>
    </section>
  );
}
