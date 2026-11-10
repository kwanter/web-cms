"use client";

import Image from "next/image";
import Link from "next/link";
import { useCallback, useMemo, useState } from "react";

import { useHomepageSliderPlayback } from "@/components/public/use-homepage-slider-playback";

import styles from "./homepage-slider.module.css";

import type { HomepageSliderSection } from "@/lib/cms-types";

type SliderItem = HomepageSliderSection["items"][number];

/** Failure identity is the slide ID plus its exact URL, so a replacement
 * image under the same ID recovers instead of inheriting the old failure. */
function imageIdentity(item: SliderItem): string {
  return `${item.id}:${item.imageUrl}`;
}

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
 *
 * Packet 4B: a failing active image excludes exactly its own ID+URL identity
 * from the usable collection, and the empty/single rules recompute from the
 * survivors (section hidden, controls and timers dropped below two items).
 * No hidden image is ever preloaded: the error handler exists only on the
 * mounted active slide, and the media element is keyed by identity so a
 * replaced URL remounts fresh instead of replaying the old failure.
 */
export function HomepageSlider({ section }: { section?: HomepageSliderSection | null }) {
  const items = useMemo(() => section?.items ?? [], [section]);
  const [activeId, setActiveId] = useState<number | null>(items[0]?.id ?? null);
  const [announcing, setAnnouncing] = useState(false);
  const [failedIdentities, setFailedIdentities] = useState<ReadonlySet<string>>(
    () => new Set<string>(),
  );

  const usableItems = useMemo(
    () => items.filter((item) => !failedIdentities.has(imageIdentity(item))),
    [items, failedIdentities],
  );

  // Drop the remembered identity while no usable slide remains so a later
  // refetch starts from the first slide instead of resurrecting a stale one.
  if (usableItems.length === 0 && (activeId !== null || announcing)) {
    setActiveId(null);
    setAnnouncing(false);
  }

  // A slide can leave the collection while it is still the remembered
  // identity — removed upstream, or its image failed. Clamping the render
  // alone would resurrect it the moment the same slide came back, so move the
  // memory onto a slide that exists. Both branches are guarded by a change, so
  // they settle on the next render instead of looping.
  if (usableItems.length > 0 && !usableItems.some((item) => item.id === activeId)) {
    setActiveId(usableItems[0]!.id);
    setAnnouncing(false);
  }

  // Failed identities never seen in the current collection cannot matter:
  // prune them so the failure state stays bounded by the live props.
  if (failedIdentities.size > 0) {
    const present = new Set(items.map(imageIdentity));
    const pruned = [...failedIdentities].filter((identity) => present.has(identity));
    if (pruned.length !== failedIdentities.size) {
      setFailedIdentities(new Set(pruned));
    }
  }

  const markImageFailed = useCallback((item: SliderItem) => {
    const identity = imageIdentity(item);
    setFailedIdentities((previous) => {
      if (previous.has(identity)) return previous;
      const next = new Set(previous);
      next.add(identity);
      return next;
    });
  }, []);

  // Automatic advance: resolves the next surviving identity against the
  // current usable collection and stays silent — rotations never announce and
  // never pause explicitly (the playback governor keeps its own state).
  const advance = useCallback(() => {
    setActiveId((current) => {
      const matched = usableItems.findIndex((item) => item.id === current);
      const index = matched >= 0 ? matched : 0;
      const next = usableItems[(index + 1) % usableItems.length];
      return next ? next.id : current;
    });
    setAnnouncing(false);
  }, [usableItems]);

  const playback = useHomepageSliderPlayback({
    enabled: section?.autoplay ?? false,
    intervalMs: section?.intervalMs ?? 0,
    count: usableItems.length,
    onAdvance: advance,
  });

  if (usableItems.length === 0) return null;

  const matchedIndex = usableItems.findIndex((item) => item.id === activeId);
  const activeIndex = matchedIndex >= 0 ? matchedIndex : 0;
  const active = usableItems[activeIndex]!;
  const total = usableItems.length;
  const position = activeIndex + 1;

  const select = (id: number) => {
    setActiveId(id);
    setAnnouncing(true);
    playback.markManualNavigation();
  };

  const step = (offset: number) => {
    const target = usableItems[(activeIndex + offset + total) % total];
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
              key={imageIdentity(active)}
              src={active.imageUrl}
              alt={active.imageAlt}
              fill
              loading="lazy"
              sizes="(max-width: 1424px) calc(100vw - 32px), 1392px"
              className={styles.image}
              onError={() => markImageFailed(active)}
            />
          </div>
          <div key={imageIdentity(active)} className={styles.panel}>
            <h2 className={styles.title}>{active.title}</h2>
            <p className={styles.description}>{active.description}</p>
            {active.buttonLabel && active.buttonUrl ? (
              <Link href={active.buttonUrl} className={styles.cta}>
                {active.buttonLabel}
              </Link>
            ) : null}
          </div>
          {total >= 2 ? (
            <div className={styles.controls}>
              <button type="button" className={`${styles.step} ${styles.previous}`} aria-label="Sebelumnya" onClick={() => step(-1)}>
                <svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="m15 18-6-6 6-6" />
                </svg>
              </button>
              <div className={styles.indicators}>
                {usableItems.map((item, index) => (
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
              <button type="button" className={`${styles.step} ${styles.next}`} aria-label="Berikutnya" onClick={() => step(1)}>
                <svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="m9 18 6-6-6-6" />
                </svg>
              </button>
              {playback.canPauseResume ? (
                <button
                  type="button"
                  className={`${styles.step} ${styles.pause}`}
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
        </figure>
        <p className={styles.status} role="status">
          {announcing ? `Slide ${position} dari ${total}: ${active.title}` : ""}
        </p>
      </div>
    </section>
  );
}
