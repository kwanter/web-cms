"use client";

import { ExternalLink } from "lucide-react";

import { ScreenIntro } from "@/components/public/shared";
import { SocialIcon } from "@/components/public/social-icon";
import { sanitizeHtml } from "@/lib/sanitize-html";

import type { ContactScreenData } from "@/lib/cms-types";

export function ContactScreen({ data }: { data: ContactScreenData }) {
  const sanitizedMap = sanitizeHtml(data.mapEmbed);
  const hasEmbeddedMap = sanitizedMap.includes("<iframe");
  const address = data.details.find((detail) => detail.label === "Alamat")?.value.trim();
  const mapUrl = address
    ? `https://www.google.com/maps?q=${encodeURIComponent(`Pengadilan Negeri Tanah Grogot, ${address}`)}&output=embed`
    : null;

  return (
    <div className="page-stack">
      <ScreenIntro
        breadcrumb={data.breadcrumb}
        title={data.title}
        description={data.description}
      />

      <div className="contact-location shell-inner">
        <section className="contact-hero">
          <h2>Informasi Kantor</h2>
          <dl className="contact-details">
            {data.details.map((d) => (
              <div key={d.label}>
                <dt>{d.label}</dt>
                <dd>{d.value}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section className="contact-map" aria-labelledby="contact-map-title">
          <h2 id="contact-map-title">Lokasi Kantor</h2>
          {hasEmbeddedMap ? (
            <div
              className="contact-map__embed"
              dangerouslySetInnerHTML={{ __html: sanitizedMap }}
            />
          ) : mapUrl ? (
            <div className="contact-map__embed">
              <iframe
                src={mapUrl}
                title="Peta lokasi kantor Pengadilan Negeri Tanah Grogot"
                loading="lazy"
                referrerPolicy="no-referrer"
              />
            </div>
          ) : (
            <div className="contact-map__placeholder">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
                <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" />
                <circle cx="12" cy="10" r="3" />
              </svg>
              <p>Peta lokasi belum tersedia. Alamat kantor tercantum pada informasi kontak di atas.</p>
            </div>
          )}
        </section>
      </div>

      {data.socialItems.length > 0 && (
        <section className="contact-social shell-inner">
          <h2>Media Sosial</h2>
          <div className="contact-social__row">
            {data.socialItems.map((s) => (
              <a
                key={s.title}
                href={s.href}
                target="_blank"
                rel="noopener noreferrer"
                className="contact-social__icon"
                aria-label={s.title}
                title={s.title}
              >
                <SocialIcon label={s.title} />
              </a>
            ))}
          </div>
        </section>
      )}

      {data.aphLinks.length > 0 && (
        <section className="shell-inner contact-related-links">
          <h2 className="contact-section-title">Link APH &amp; Instansi Terkait</h2>
          <div className="aph-link-grid">
            {data.aphLinks.map((l) => (
              <a
                key={l.href}
                href={l.href}
                target="_blank"
                rel="noopener noreferrer"
                className="aph-link"
                aria-label={`${l.title} (terbuka di tab baru)`}
                title={l.href}
              >
                <span className="aph-link__title">{l.title}</span>
                <ExternalLink size={16} aria-hidden="true" />
              </a>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
