"use client";

import Link from "next/link";

import { useRotatingIndex } from "@/components/use-rotating-index";

import type { SidebarSlide } from "@/lib/cms-types";

function isExternalHref(href: string) {
  return href.startsWith("http://") || href.startsWith("https://");
}

export function SidebarInfoSlider({ items }: { items: SidebarSlide[] }) {
  const { activeIndex, goNext, goPrevious, goTo } = useRotatingIndex(items.length, 5200);
  const active = items[activeIndex];

  if (!active) {
    return <p className="plain-text">Panel sidebar akan tampil setelah data tersedia.</p>;
  }

  return (
    <div className="sidebar-slider">
      <div className="sidebar-slider__header">
        <div>
          <p className="eyebrow">Sidebar Dinamis</p>
          <h2>{active.title}</h2>
        </div>
        <div className="carousel-actions">
          <button type="button" className="carousel-arrow" onClick={goPrevious} aria-label="Panel sebelumnya">
            Sebelumnya
          </button>
          <button type="button" className="carousel-arrow" onClick={goNext} aria-label="Panel berikutnya">
            Berikutnya
          </button>
        </div>
      </div>

      {active.description ? <p className="plain-text">{active.description}</p> : null}

      <div className="card-stack">
        {active.items.map((item) => {
          const key = `${active.id}-${item.title}-${item.href ?? item.meta ?? "item"}`;

          if (!item.href) {
            return (
              <article key={key} className="mini-card">
                <div>
                  <h3>{item.title}</h3>
                  {item.description ? <p>{item.description}</p> : null}
                </div>
                {item.meta ? <span>{item.meta}</span> : null}
              </article>
            );
          }

          if (isExternalHref(item.href)) {
            return (
              <a key={key} href={item.href} target="_blank" rel="noreferrer" className="mini-card">
                <div>
                  <h3>{item.title}</h3>
                  {item.description ? <p>{item.description}</p> : null}
                </div>
                {item.meta ? <span>{item.meta}</span> : null}
              </a>
            );
          }

          return (
            <Link key={key} href={item.href} className="mini-card">
              <div>
                <h3>{item.title}</h3>
                {item.description ? <p>{item.description}</p> : null}
              </div>
              {item.meta ? <span>{item.meta}</span> : null}
            </Link>
          );
        })}
      </div>

      <div className="carousel-dots">
        {items.map((item, index) => (
          <button
            key={item.id}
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
