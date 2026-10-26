import Image from "next/image";
import Link from "next/link";

import styles from "./homepage-slider.module.css";

import type { HomepageSliderSection } from "@/lib/cms-types";

/**
 * Public homepage information slider (Packet 1E): the first eligible slide
 * renders statically. Carousel controls, timers, and playback behavior are
 * later packets (2C/3x) and must not appear here yet. Absent, null, or empty
 * data renders no section, keeping the court banner as the page anchor.
 * Titles and descriptions render through JSX default escaping — never
 * injected HTML.
 */
export function HomepageSlider({ section }: { section?: HomepageSliderSection | null }) {
  const slide = section?.items[0];
  if (!slide) return null;

  return (
    <section className={styles.slider} aria-label="Informasi beranda">
      <div className={styles.frame}>
        <figure className={styles.slide}>
          <div className={styles.media}>
            <Image
              src={slide.imageUrl}
              alt={slide.imageAlt}
              fill
              loading="lazy"
              sizes="(max-width: 1424px) calc(100vw - 32px), 1392px"
              className={styles.image}
            />
          </div>
          <div className={styles.panel}>
            <h2 className={styles.title}>{slide.title}</h2>
            <p className={styles.description}>{slide.description}</p>
            {slide.buttonLabel && slide.buttonUrl ? (
              <Link href={slide.buttonUrl} className={styles.cta}>
                {slide.buttonLabel}
              </Link>
            ) : null}
          </div>
        </figure>
      </div>
    </section>
  );
}
