"use client";

import Image from "next/image";
import Link from "next/link";

import { useRotatingIndex } from "@/components/use-rotating-index";

import type { QuickLink } from "@/lib/cms-types";

function isExternalHref(href: string) {
  return href.startsWith("http://") || href.startsWith("https://");
}

export function InnovationBannerSlider({ items }: { items: QuickLink[] }) {
  const { activeIndex, goNext, goPrevious, goTo } = useRotatingIndex(items.length, 4800);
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
    <div className="innovation-slider">
      <div className="innovation-slider__header">
        {items.length > 1 ? (
          <div className="carousel-actions">
            <button type="button" className="carousel-arrow" onClick={goPrevious} aria-label="Banner sebelumnya">
              Sebelumnya
            </button>
            <button type="button" className="carousel-arrow" onClick={goNext} aria-label="Banner berikutnya">
              Berikutnya
            </button>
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
            onClick={() => goTo(index)}
          />
        ))}
      </div>
    </div>
  );
}
