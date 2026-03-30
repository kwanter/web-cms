"use client";

import Image from "next/image";

import { useRotatingIndex } from "@/components/use-rotating-index";

import type { VideoCard } from "@/lib/cms-types";

export function YoutubeCarousel({ items }: { items: VideoCard[] }) {
  const { activeIndex, goTo } = useRotatingIndex(items.length);
  const active = items[activeIndex];

  if (!active) {
    return <p className="plain-text">Belum ada video kanal resmi yang disinkronkan.</p>;
  }

  return (
    <div className="video-carousel">
      <div className="video-carousel__player">
        <iframe
          src={active.embedUrl}
          title={active.title}
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
          allowFullScreen
        />
      </div>

      <div className="video-carousel__summary">
        <div>
          <p className="eyebrow">YouTube Resmi</p>
          <h3>{active.title}</h3>
          {active.description ? <p>{active.description}</p> : null}
          {active.meta ? <span>{active.meta}</span> : null}
        </div>
        <a href={active.href} target="_blank" rel="noreferrer" className="button button--primary">
          Tonton di YouTube
        </a>
      </div>

      <div className="video-carousel__rail">
        {items.map((item, index) => (
          <button
            key={`${item.title}-${item.href}`}
            type="button"
            className={index === activeIndex ? "video-thumb video-thumb--active" : "video-thumb"}
            onClick={() => goTo(index)}
          >
            <div className="video-thumb__image">
              <Image src={item.image} alt={item.title} fill sizes="160px" />
            </div>
            <div>
              <strong>{item.title}</strong>
              {item.meta ? <span>{item.meta}</span> : null}
            </div>
          </button>
        ))}
      </div>
    </div>
  );
}
