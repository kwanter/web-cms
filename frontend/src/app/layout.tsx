import { Lora, Marcellus, Source_Sans_3 } from "next/font/google";

import { Toaster } from "@/components/ui/sonner";
import { getFrontendOrigin } from "@/lib/api-config";

import type { Metadata } from "next";


import "./globals.css";

const sourceSans = Source_Sans_3({
  subsets: ["latin"],
  variable: "--font-body",
});

const marcellus = Marcellus({
  subsets: ["latin"],
  weight: "400",
  variable: "--font-display",
});

const lora = Lora({
  subsets: ["latin"],
  variable: "--font-reading",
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
    icon: "/assets/pn-tanah-grogot-logo.png",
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
