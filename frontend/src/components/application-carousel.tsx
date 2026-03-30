"use client";

import Image from "next/image";
import Link from "next/link";

import { useRotatingIndex } from "@/components/use-rotating-index";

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
      <a href={item.href} target={item.target ?? "_blank"} rel="noreferrer" className={className}>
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

export function ApplicationCarousel({ items }: { items: QuickLink[] }) {
  const { activeIndex, goNext, goPrevious, goTo } = useRotatingIndex(items.length, 5500);
  const active = items[activeIndex];

  if (!active) {
    return <p className="plain-text">Aplikasi unggulan akan muncul setelah diaktifkan pada CMS.</p>;
  }

  return (
    <div className="spotlight-carousel">
      <div className="spotlight-carousel__header">
        <div>
          <p className="eyebrow">Aplikasi Publik</p>
          <h2>Slider aplikasi dan layanan utama</h2>
        </div>
        <div className="carousel-actions">
          <button type="button" className="carousel-arrow" onClick={goPrevious} aria-label="Slide sebelumnya">
            Sebelumnya
          </button>
          <button type="button" className="carousel-arrow" onClick={goNext} aria-label="Slide berikutnya">
            Berikutnya
          </button>
        </div>
      </div>

      <div className="spotlight-carousel__body">
        <div className="spotlight-carousel__media">
          <Image src={active.image} alt={active.title} fill sizes="(max-width: 900px) 100vw, 50vw" />
        </div>
        <div className="spotlight-carousel__content">
          {active.badge ? <span className="pill pill--soft">{active.badge}</span> : null}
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
            onClick={() => goTo(index)}
          />
        ))}
      </div>
    </div>
  );
}
