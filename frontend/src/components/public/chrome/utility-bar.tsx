import { Mail, MapPin, Phone } from "lucide-react";

import { IntegrityLogo } from "./integrity-logo";
import { SocialIcon } from "./social-icon";

import type { SiteSettingsView } from "@/lib/cms-types";

export function UtilityBar({ settings }: { settings: SiteSettingsView }) {
  return (
    <div className="utility-bar">
      <div className="shell-inner utility-bar__inner">
        {/* Contact info left */}
        <div className="utility-bar__left">
          {settings.tagline.trim() ? (
            <span className="utility-bar__slogan utility-bar__slogan--desktop">
              {settings.tagline}
            </span>
          ) : null}
          {settings.address ? (
            <span className="utility-bar__item utility-bar__address utility-bar__item--desktop">
              <MapPin size={13} strokeWidth={2} />
              {settings.address}
            </span>
          ) : null}
          {settings.phone ? (
            <a
              href={`tel:${settings.phone}`}
              className="utility-bar__item utility-bar__phone utility-bar__item--primary"
            >
              <Phone size={13} strokeWidth={2} />
              {settings.phone}
            </a>
          ) : null}
          {settings.email ? (
            <span className="utility-bar__item utility-bar__email utility-bar__item--desktop utility-bar__item--landscape">
              <Mail size={13} strokeWidth={2} />
              {settings.email}
            </span>
          ) : null}
        </div>

        {/* Social links right */}
        <div className="utility-bar__social">
          {Object.entries(settings.integrityLogos ?? {}).map(([label, src]) => (
            src ? <IntegrityLogo key={`${label}:${src}`} src={src} label={label} /> : null
          ))}
          {Object.entries(settings.socialLinks).map(([label, href]) => (
            <a
              key={label}
              href={href}
              target="_blank"
              rel="noopener noreferrer"
              className="utility-bar__social-link"
              aria-label={label}
            >
              <SocialIcon platform={label} />
            </a>
          ))}
        </div>
      </div>
    </div>
  );
}
