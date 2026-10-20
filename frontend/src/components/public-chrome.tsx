"use client";

import { Suspense, type ReactNode } from "react";

import { AccessibilityControls } from "@/components/accessibility-controls";
import { SiteFooter } from "@/components/public/chrome/site-footer";
import { SiteHeader } from "@/components/public/chrome/site-header";
import { UtilityBar } from "@/components/public/chrome/utility-bar";
import { PublicTranslationProvider } from "@/components/public/translation/public-translation";
import VisitorTracker from "@/components/visitor-tracker";

import type { ChromeViewModel } from "@/lib/cms-types";

type PublicChromeProps = ChromeViewModel & {
  children: ReactNode;
};

export function PublicChrome({ children, settings, headerMenu }: PublicChromeProps) {
  return (
    <div className="public-shell">
      {/*
        The translation runtime wraps the whole shell: it owns the provider host,
        the remembered language across public navigations and the
        hard-navigation guard, and it is the same instance on every page —
        unlike the visible control, which only the home sidebar renders.
      */}
      <PublicTranslationProvider>
        {/* Skip link for keyboard users */}
        <a
          href="#main-content"
          className="skip-link"
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              const mainContent = document.getElementById("main-content");
              mainContent?.focus();
            }
          }}
        >
          Langsung ke konten utama
        </a>
        <Suspense>
          <VisitorTracker />
        </Suspense>

        {/* ── Utility bar ────────────────────────────────────── */}
        <UtilityBar settings={settings} />

        {/* ── Header: logo + text | menu + CTA ──────────────── */}
        <SiteHeader headerMenu={headerMenu} />

        {/* ── Main content ─────────────────────────────────────── */}
        <main id="main-content" className="animate-page-entrance" tabIndex={-1}>
          {children}
        </main>

        {/* ── Footer ──────────────────────────────────────────── */}
        <SiteFooter settings={settings} />

        <AccessibilityControls
          defaults={settings.accessibilityDefaults}
          accessibility={settings.accessibility}
          textToSpeech={settings.textToSpeech}
        />
      </PublicTranslationProvider>
    </div>
  );
}
