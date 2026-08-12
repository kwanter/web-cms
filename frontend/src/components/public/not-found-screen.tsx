"use client";

import Link from "next/link";

export function NotFoundScreen() {
  return (
    <section className="shell-inner not-found-wrap">
      <div className="not-found-card">
        <p className="not-found-card__code">404</p>
        <h1>Halaman Tidak Ditemukan</h1>
        <p>
          Maaf, halaman yang Anda cari tidak tersedia. Silakan kembali ke
          beranda, buka pencarian, atau menuju layanan publik.
        </p>
        <div className="not-found-actions">
          <Link href="/" className="button button--primary">
            Kembali ke Beranda
          </Link>
          <Link href="/pencarian" className="button button--ghost">
            Buka Pencarian
          </Link>
        </div>
      </div>
    </section>
  );
}
