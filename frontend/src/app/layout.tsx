import localFont from "next/font/local";

import { Toaster } from "@/components/ui/sonner";
import { getFrontendOrigin } from "@/lib/api-config";

import type { Metadata } from "next";


import "./globals.css";

// Self-hosted latin subsets (next/font/local): builds no longer depend on
// Google Fonts being reachable, and the browser never contacts Google for
// font binaries. Files downloaded from the previously served google-font
// woff2s (identical latin subsets).
const sourceSans = localFont({
  src: "../fonts/SourceSans3-latin-variable.woff2",
  weight: "200 900",
  variable: "--font-body",
  display: "swap",
});

const marcellus = localFont({
  src: "../fonts/Marcellus-latin-400.woff2",
  weight: "400",
  variable: "--font-display",
  display: "swap",
});

const lora = localFont({
  src: "../fonts/Lora-latin-variable.woff2",
  weight: "400 700",
  variable: "--font-reading",
  display: "swap",
});

const frontendOrigin = getFrontendOrigin();

export const metadata: Metadata = {
  // Resolves relative canonical/OG URLs (e.g. paginated-listing canonicals)
  // against the real origin; omitted when FRONTEND_URL is unset so
  // env-free validation builds keep working.
  ...(frontendOrigin ? { metadataBase: new URL(frontendOrigin) } : {}),
  title: "Pengadilan Negeri Tanah Grogot",
  description:
    "Situs resmi Pengadilan Negeri Tanah Grogot: jadwal sidang, berita, pengumuman, maklumat pelayanan, dan informasi layanan publik.",
  icons: {
    icon: "/assets/pn-tanah-grogot-logo-144.png",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="id"
      className={`${sourceSans.variable} ${marcellus.variable} ${lora.variable}`}
    >
      <body suppressHydrationWarning>
        <Toaster />
        {children}
      </body>
    </html>
  );
}
