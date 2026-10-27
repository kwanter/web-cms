"use client";

import { ChevronLeft, ChevronRight, ExternalLink, Play } from "lucide-react";
import Image from "next/image";
import { useRef } from "react";

import { useRotatingIndex } from "@/components/use-rotating-index";

import type { VideoCard } from "@/lib/cms-types";

export function YoutubeCarousel({ items }: { items: VideoCard[] }) {
  const { activeIndex, goTo } = useRotatingIndex(items.length);
  const railRef = useRef<HTMLDivElement>(null);
  const active = items[activeIndex];

  const handleScroll = (direction: "left" | "right") => {
    if (!railRef.current) return;
    const scrollAmount = railRef.current.offsetWidth * 0.6;
    railRef.current.scrollBy({
      left: direction === "right" ? scrollAmount : -scrollAmount,
      behavior: "smooth",
    });
  };

  if (!active) {
    return <p className="plain-text">Belum ada video kanal resmi yang disinkronkan.</p>;
  }

  return (
    <div className="video-carousel">
      {/* ── Main player ─────────────────────────────────────────── */}
      <div className="video-carousel__player">
        <iframe
          src={active.embedUrl}
          title={active.title}
          loading="lazy"
          referrerPolicy="strict-origin-when-cross-origin"
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
          allowFullScreen
        />
      </div>

      {/* ── Summary: badge + title + meta + button ─────────────── */}
      <div className="video-carousel__summary">
        <div className="video-carousel__summary-body">
          <div className="video-carousel__summary-header">
            <span className="video-carousel__youtube-badge">
              <svg
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="currentColor"
                aria-hidden="true"
              >
                <path d="M23.5 6.2a3 3 0 0 0-2.1-2.1C19.5 3.5 12 3.5 12 3.5s-7.5 0-9.4.6A3 3 0 0 0 .5 6.2C0 8.1 0 12 0 12s0 3.9.5 5.8a3 3 0 0 0 2.1 2.1c1.9.6 9.4.6 9.4.6s7.5 0 9.4-.6a3 3 0 0 0 2.1-2.1C24 15.9 24 12 24 12s0-3.9-.5-5.8zM9.6 15.6V8.4l6.3 3.6-6.3 3.6z" />
              </svg>
              YouTube Resmi
            </span>
            <h3>{active.title}</h3>
          </div>
          {active.meta ? <span className="video-carousel__meta">{active.meta}</span> : null}
          {active.description ? (
            <p className="video-carousel__description">{active.description}</p>
          ) : null}
        </div>
        <a
          href={active.href}
          target="_blank"
          rel="noopener noreferrer"
          className="button button--primary video-carousel__cta"
        >
          <ExternalLink size={15} strokeWidth={2.5} />
          Tonton di YouTube
        </a>
      </div>

      {/* ── Thumbnail rail ──────────────────────────────────────── */}
      <div className="video-carousel__rail-wrapper">
        <button
          type="button"
          className="video-carousel__scroll-btn video-carousel__scroll-btn--left"
          onClick={() => handleScroll("left")}
          aria-label="Geser kiri"
        >
          <ChevronLeft size={18} />
        </button>
        <div className="video-carousel__rail" ref={railRef}>
          {items.map((item, index) => (
            <button
              key={`${item.title}-${item.href}`}
              type="button"
              className={index === activeIndex ? "video-thumb video-thumb--active" : "video-thumb"}
              onClick={() => goTo(index)}
            >
              <div className="video-thumb__image">
                <Image src={item.image} alt={item.title} fill sizes="160px" />
                {/* Play indicator overlay */}
                <div className="video-thumb__play-overlay" aria-hidden="true">
                  <div className="video-thumb__play-btn">
                    <Play size={12} fill="currentColor" strokeWidth={0} />
                  </div>
                </div>
              </div>
              <div className="video-thumb__info">
                <strong>{item.title}</strong>
                {item.meta ? <span>{item.meta}</span> : null}
              </div>
            </button>
          ))}
        </div>
        <button
          type="button"
          className="video-carousel__scroll-btn video-carousel__scroll-btn--right"
          onClick={() => handleScroll("right")}
          aria-label="Geser kanan"
        >
          <ChevronRight size={18} />
        </button>
      </div>
    </div>
  );
}
