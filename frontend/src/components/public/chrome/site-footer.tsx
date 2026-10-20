import { Mail, MapPin, Phone } from "lucide-react";
import Link from "next/link";

import type { SiteSettingsView } from "@/lib/cms-types";

export function SiteFooter({ settings }: { settings: SiteSettingsView }) {
  return (
    <footer className="site-footer">
      <div className="shell-inner">
        {/* Mobile Accordion */}
        <div className="footer-accordion footer-mobile-only">
          <details>
            <summary>Tautan Terkait</summary>
            <nav aria-label="Footer navigation">
              <ul className="footer-links">
                {Object.entries(settings.footerAphLinks).map(
                  ([label, href]) => (
                    <li key={label}>
                      <a
                        href={href}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="footer-link"
                      >
                        {label}
                        <span className="sr-only">(terbuka di tab baru)</span>
                      </a>
                    </li>
                  ),
                )}
              </ul>
            </nav>
          </details>
          <details>
            <summary>Hubungi Kami</summary>
            <div className="footer-accordion-content">
              <address className="footer-address">
                <p>
                  <MapPin size={14} aria-hidden="true" /> {settings.address}
                </p>
                <p>
                  <Phone size={14} aria-hidden="true" />{" "}
                  <a href={`tel:${settings.phone}`}>{settings.phone}</a>
                </p>
                <p>
                  <Mail size={14} aria-hidden="true" />{" "}
                  <a href={`mailto:${settings.email}`}>{settings.email}</a>
                </p>
              </address>
              {Object.keys(settings.footerLinks).length > 0 && (
                <ul className="footer-links footer-links--contact">
                  {Object.entries(settings.footerLinks).map(
                    ([label, href]) => (
                      <li key={label}>
                        <Link href={href} className="footer-link">
                          {label}
                        </Link>
                      </li>
                    ),
                  )}
                </ul>
              )}
            </div>
          </details>
          <details>
            <summary>Layanan</summary>
            <ul className="footer-links">
              {Object.entries(settings.footerLayananLinks).map(
                ([label, href]) => (
                  <li key={label}>
                    <a
                      href={href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="footer-link"
                    >
                      {label}
                      <span className="sr-only">(terbuka di tab baru)</span>
                    </a>
                  </li>
                ),
              )}
            </ul>
          </details>
          <details>
            <summary>Jam & Statistik</summary>
            <div className="footer-accordion-content">
              <div className="footer-hours">
                <p>
                  <strong>Jam Layanan:</strong>
                </p>
                <p>Senin - Kamis: {settings.serviceHoursMonThu}</p>
                <p>Jumat: {settings.serviceHoursFri}</p>
                <p>
                  <strong>Istirahat:</strong> {settings.breakHoursMonThu}
                </p>
                <p>
                  <strong>Istirahat Jumat:</strong> {settings.breakHoursFri}
                </p>
              </div>
              <div className="footer-stats">
                <p>
                  Hari ini: <span>{settings.visitorStats.today}</span>
                </p>
                <p>
                  Minggu ini: <span>{settings.visitorStats.week}</span>
                </p>
                <p>
                  Tahun ini: <span>{settings.visitorStats.year}</span>
                </p>
                <p>
                  Total: <span>{settings.visitorStats.total}</span>
                </p>
              </div>
            </div>
          </details>
        </div>

        {/* Tablet+ Grid */}
        <div className="footer-grid footer-desktop-only">
          <nav aria-label="Footer navigation">
            <h3>Tautan Terkait</h3>
            <ul className="footer-links">
              {Object.entries(settings.footerAphLinks).map(
                ([label, href]) => (
                  <li key={label}>
                    <a
                      href={href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="footer-link"
                    >
                      {label}
                      <span className="sr-only">(terbuka di tab baru)</span>
                    </a>
                  </li>
                ),
              )}
            </ul>
          </nav>

          <div>
            <h3>Hubungi Kami</h3>
            <address className="footer-address">
              <p>
                <MapPin size={14} aria-hidden="true" /> {settings.address}
              </p>
              <p>
                <Phone size={14} aria-hidden="true" />{" "}
                <a href={`tel:${settings.phone}`}>{settings.phone}</a>
              </p>
              <p>
                <Mail size={14} aria-hidden="true" />{" "}
                <a href={`mailto:${settings.email}`}>{settings.email}</a>
              </p>
            </address>
            {Object.keys(settings.footerLinks).length > 0 && (
              <ul className="footer-links footer-links--contact">
                {Object.entries(settings.footerLinks).map(
                  ([label, href]) => (
                    <li key={label}>
                      <Link href={href} className="footer-link">
                        {label}
                      </Link>
                    </li>
                  ),
                )}
              </ul>
            )}
          </div>

          <div>
            <h3>Layanan</h3>
            <ul className="footer-links">
              {Object.entries(settings.footerLayananLinks).map(
                ([label, href]) => (
                  <li key={label}>
                    <a
                      href={href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="footer-link"
                    >
                      {label}
                      <span className="sr-only">(terbuka di tab baru)</span>
                    </a>
                  </li>
                ),
              )}
            </ul>
          </div>

          <div>
            <h3>Jam Layanan</h3>
            <div className="footer-hours">
              <p>Senin - Kamis: {settings.serviceHoursMonThu}</p>
              <p>
                <strong>Istirahat:</strong> {settings.breakHoursMonThu}
              </p>
              <p>Jumat: {settings.serviceHoursFri}</p>
              <p>
                <strong>Istirahat:</strong> {settings.breakHoursFri}
              </p>
            </div>
            <h3>Statistik</h3>
            <div className="footer-stats">
              <p>
                Hari ini: <span>{settings.visitorStats.today}</span>
              </p>
              <p>
                Minggu ini: <span>{settings.visitorStats.week}</span>
              </p>
              <p>
                Tahun ini: <span>{settings.visitorStats.year}</span>
              </p>
              <p>
                Total: <span>{settings.visitorStats.total}</span>
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Copyright */}
      <div className="footer-copyright">
        © {new Date().getFullYear()} Pengadilan Negeri Tanah Grogot Kelas II
      </div>
    </footer>
  );
}
