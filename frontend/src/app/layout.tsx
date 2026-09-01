import { Lora, Marcellus, Source_Sans_3 } from "next/font/google";

import { Toaster } from "@/components/ui/sonner";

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

export const metadata: Metadata = {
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
