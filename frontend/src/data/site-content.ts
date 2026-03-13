export type MenuItem = {
  label: string;
  href: string;
};

export type QuickLink = {
  title: string;
  href: string;
  image: string;
};

export type DetailItem = {
  label: string;
  value: string;
};

export type ListItem = {
  title: string;
  description?: string;
  meta?: string;
  href?: string;
  badge?: string;
};

export type StatItem = {
  label: string;
  value: string;
  helper: string;
};

export type HeroPanel = {
  eyebrow?: string;
  title: string;
  description: string;
};

export const siteSettings = {
  title: "Pengadilan Negeri Tanah Grogot",
  formalTitle: "Mahkamah Agung Republik Indonesia",
  tagline: "Transparan, akuntabel, dan responsif untuk layanan peradilan publik.",
  phone: "Telp. (0543) 21012",
  email: "pn.tanahgrogot@gmail.com",
  address:
    "Jl. Jenderal Sudirman No. 19, Tanah Grogot, Paser, Kalimantan Timur",
  serviceHours: "08.00 - 16.00 WITA",
};

export const mainMenu: MenuItem[] = [
  { label: "Beranda", href: "/" },
  { label: "Tentang Pengadilan", href: "/halaman/profil-layanan" },
  { label: "Layanan Publik", href: "/jadwal-sidang" },
  { label: "Layanan Hukum", href: "/statistik-perkara" },
  { label: "Berita", href: "/berita" },
  { label: "Hubungi Kami", href: "/hubungi-kami" },
  { label: "Reformasi Birokrasi", href: "/survei" },
];

export const quickLinks: QuickLink[] = [
  {
    title: "Informasi Perkara",
    href: "/jadwal-sidang",
    image: "/assets/quick-informasi-perkara.jpg",
  },
  {
    title: "Maklumat Pelayanan",
    href: "/maklumat-pelayanan",
    image: "/assets/quick-maklumat.jpg",
  },
  {
    title: "Galeri Video Foto",
    href: "/galeri",
    image: "/assets/quick-galeri.jpg",
  },
  {
    title: "Survei Kepuasan",
    href: "/survei",
    image: "/assets/quick-survei.jpg",
  },
];

export const heroPanels: HeroPanel[] = [
  {
    eyebrow: "Headline Utama",
    title: "Pemantauan layanan publik dan agenda pengadilan diperbarui real-time.",
    description:
      "Sorotan utama menempatkan informasi paling mendesak di bagian teratas portal publik.",
  },
  {
    eyebrow: "Maklumat Pelayanan",
    title: "Dokumen pelayanan publik tersedia dalam format visual yang mudah dipahami.",
    description:
      "Setiap maklumat dipublikasikan dalam viewer lebar untuk akses cepat pada desktop maupun mobile.",
  },
  {
    eyebrow: "Maklumat Informasi",
    title: "Hak atas informasi publik disajikan berdampingan dengan maklumat pelayanan.",
    description:
      "Desain Paper memperlakukan dua dokumen resmi ini sebagai pasangan konten utama.",
  },
];

export const homeSidebarCards: ListItem[] = [
  {
    title: "Jam Pelayanan",
    description: "Senin sampai Jumat 08.00 - 16.00 WITA",
  },
  {
    title: "Kontak Cepat & WhatsApp",
    description: "Admin PTSP siap membantu permintaan informasi dasar.",
  },
  {
    title: "Inovasi Minggu Ini",
    description: "Antrian digital terpadu untuk PTSP dan jadwal sidang.",
  },
];

export const latestTopics: ListItem[] = [
  {
    title: "Berita terbaru pengadilan",
    description: "Agenda pimpinan, kegiatan lembaga, dan pembaruan layanan.",
  },
  {
    title: "Pengumuman resmi",
    description: "Informasi penetapan, hasil seleksi, dan pemberitahuan publik.",
  },
  {
    title: "Relaas panggilan sidang",
    description: "Daftar relaas aktif yang mudah dipindai berdasarkan nomor perkara.",
  },
];

export const caseStatisticsHighlights: StatItem[] = [
  { label: "Perkara Masuk", value: "148", helper: "Maret 2026" },
  { label: "Perkara Putus", value: "133", helper: "Tingkat selesai 89%" },
  { label: "Sisa Perkara", value: "29", helper: "Turun 11% dari bulan lalu" },
];

export const rssItems: ListItem[] = [
  {
    title: "MA RI: Pembaruan kebijakan administrasi peradilan",
    meta: "3 jam lalu",
  },
  {
    title: "Badilum: Monitoring integrasi SIPP daerah berjalan stabil",
    meta: "Kemarin",
  },
  {
    title: "Publikasi terbaru: ringkasan survei kepuasan semester I",
    meta: "2 hari lalu",
  },
];

export const appCards: ListItem[] = [
  {
    title: "PTSP Online",
    description: "Layanan permohonan informasi dan administrasi satu pintu.",
    badge: "Aktif",
  },
  {
    title: "e-Court & e-Litigasi",
    description: "Akses layanan elektronik Mahkamah Agung dari satu portal.",
    badge: "Terhubung",
  },
  {
    title: "Jadwal Sidang",
    description: "Pencarian jadwal sidang berbasis integrasi SIPP.",
    badge: "Populer",
  },
  {
    title: "Survei SKM/IPK",
    description: "Form survei kepuasan masyarakat dan persepsi korupsi.",
    badge: "Live",
  },
  {
    title: "Galeri Kegiatan",
    description: "Dokumentasi foto dan video kelembagaan.",
  },
  {
    title: "Maklumat Pelayanan",
    description: "Viewer maklumat pelayanan publik dan informasi publik.",
  },
  {
    title: "Statistik Perkara",
    description: "Ringkasan grafik, tabel, dan dokumen unduhan.",
  },
  {
    title: "Hubungi Kami",
    description: "Kontak unit kerja, WhatsApp bantuan, dan peta kantor.",
  },
];

export const featuredArticle = {
  title: "Pelayanan terpadu PN Tanah Grogot semakin ringkas melalui alur digital baru",
  description:
    "Portal publik dan dashboard CMS kini merangkum berita, pengumuman, statistik perkara, dan kontak bantuan dari satu pengalaman yang konsisten.",
  meta: "12 Maret 2026 • Humas • Berita Utama",
};

export const newsCards: ListItem[] = [
  {
    title: "Kolaborasi layanan PTSP dengan kanal WhatsApp resmi",
    meta: "11 Maret 2026",
  },
  {
    title: "Rilis fitur pencarian jadwal sidang yang diperbarui",
    meta: "10 Maret 2026",
  },
  {
    title: "Monitoring statistik perkara kuartal pertama",
    meta: "8 Maret 2026",
  },
  {
    title: "Tim humas memperbarui galeri kegiatan bulanan",
    meta: "6 Maret 2026",
  },
  {
    title: "Publikasi maklumat pelayanan dalam tampilan viewer baru",
    meta: "5 Maret 2026",
  },
  {
    title: "Sinkronisasi RSS dan berita MA berjalan stabil",
    meta: "3 Maret 2026",
  },
];

export const relatedTopics: ListItem[] = [
  { title: "Kategori: Layanan publik" },
  { title: "Kategori: Agenda sidang" },
  { title: "Kategori: Inovasi digital" },
];

export const latestAnnouncements: ListItem[] = [
  { title: "Seleksi penyedia jasa tahun anggaran 2026", meta: "12 Maret 2026" },
  { title: "Perubahan jam layanan selama kegiatan internal", meta: "9 Maret 2026" },
  { title: "Pemberitahuan pembaruan kanal pengaduan", meta: "5 Maret 2026" },
];

export const articleMeta: DetailItem[] = [
  { label: "Tanggal", value: "12 Maret 2026" },
  { label: "Penulis", value: "Tim Humas PN Tanah Grogot" },
  { label: "Kategori", value: "Layanan Publik" },
];

export const articleBody = [
  "Pengadilan Negeri Tanah Grogot menata ulang pengalaman publik melalui portal baru yang mengutamakan keterbacaan, struktur informasi resmi, dan akses layanan yang lebih cepat.",
  "Konversi dari desain Paper ke Next.js menjaga hierarki visual yang sama: utility strip, branding row, main menu, modul konten utama, hingga footer layanan dan statistik pengunjung.",
  "Setiap modul dirancang agar nantinya dapat dihubungkan ke data CMS, mulai dari berita, pengumuman, relaas, statistik perkara, aplikasi, sampai hasil survei kepuasan.",
];

export const articleGallery: ListItem[] = [
  { title: "Dokumentasi ruang layanan terpadu" },
  { title: "Ringkasan tampilan dashboard admin" },
  { title: "Preview modul statistik perkara" },
];

export const relatedArticles: ListItem[] = [
  { title: "Pembaruan halaman maklumat pelayanan publik" },
  { title: "Galeri kegiatan semester I mulai tayang" },
  { title: "Tim admin memusatkan publikasi melalui CMS" },
];

export const staticPageSections: ListItem[] = [
  {
    title: "Konten utama rich text",
    description:
      "Halaman template menampung heading, daftar layanan, tabel ringkasan, dan embed media resmi.",
  },
  {
    title: "Dokumen dan lampiran",
    description:
      "Area ini disiapkan untuk dokumen keputusan, SOP, atau formulir unduhan.",
  },
  {
    title: "Konten terkait / CTA layanan",
    description:
      "Menautkan pengunjung ke jadwal sidang, kontak bantuan, dan berita terkait kebijakan.",
  },
];

export const staticSidebar: ListItem[] = [
  { title: "Side navigation", description: "Profil, tugas pokok, visi misi, struktur organisasi." },
  { title: "Info cepat", description: "Jam layanan, nomor penting, dan kanal pengaduan." },
  { title: "Kontak unit kerja", description: "PTSP, Humas, Informasi, serta Sekretariat." },
];

export const announcementRows: ListItem[] = [
  { title: "Pengumuman seleksi tenaga pendukung 2026", meta: "12 Maret 2026 • Pengadaan" },
  { title: "Pemberitahuan penyesuaian jadwal pelayanan", meta: "8 Maret 2026 • Pelayanan" },
  { title: "Pengumuman hasil evaluasi vendor internal", meta: "5 Maret 2026 • Pengadaan" },
  { title: "Undangan sosialisasi reformasi birokrasi", meta: "1 Maret 2026 • Kegiatan" },
  { title: "Perubahan kebijakan penggunaan formulir manual", meta: "25 Februari 2026 • Layanan" },
];

export const relaasRows: ListItem[] = [
  { title: "57/Pdt.G/2026/PN Tgt • Ahmad vs Budi", meta: "Sidang 18 Maret 2026 • Relaas aktif" },
  { title: "14/Pid.B/2026/PN Tgt • Negara vs RZ", meta: "Sidang 19 Maret 2026 • Relaas aktif" },
  { title: "09/Pdt.P/2026/PN Tgt • Suryani", meta: "Sidang 20 Maret 2026 • Relaas aktif" },
  { title: "88/Pid.Sus/2026/PN Tgt • Negara vs MF", meta: "Sidang 22 Maret 2026 • Relaas aktif" },
];

export const procurementRows: ListItem[] = [
  { title: "Pengadaan perangkat konferensi ruang sidang", meta: "Nilai pagu Rp185.000.000" },
  { title: "Pengadaan perawatan jaringan dan perangkat kerja", meta: "Nilai pagu Rp74.000.000" },
  { title: "Pengadaan furnitur area layanan publik", meta: "Nilai pagu Rp42.500.000" },
];

export const achievements: ListItem[] = [
  { title: "Predikat layanan publik prima", meta: "2025" },
  { title: "Kepatuhan pelaporan tepat waktu", meta: "2025" },
  { title: "Integrasi data perkara terbaik regional", meta: "2024" },
  { title: "Apresiasi inovasi layanan digital", meta: "2024" },
];

export const searchResults: ListItem[] = [
  {
    title: "Berita: Peluncuran tampilan baru portal publik",
    description: "Merangkum pembaruan hero, modul berita, dan statistik perkara.",
    meta: "Berita",
  },
  {
    title: "Pengumuman: Penyesuaian jam layanan",
    description: "Pemberitahuan operasional selama agenda internal pengadilan.",
    meta: "Pengumuman",
  },
  {
    title: "Halaman: Profil layanan dan kontak unit kerja",
    description: "Halaman statis berisi informasi kelembagaan dan unit layanan.",
    meta: "Halaman",
  },
  {
    title: "Relaas: Daftar relaas panggilan sidang terbaru",
    description: "Ringkasan relaas aktif berdasarkan nomor perkara.",
    meta: "Relaas",
  },
];

export const statisticsKpis: StatItem[] = [
  { label: "Perkara Masuk", value: "148", helper: "naik 7%" },
  { label: "Perkara Putus", value: "133", helper: "naik 9%" },
  { label: "Sisa Perkara", value: "29", helper: "turun 11%" },
];

export const statisticsTable: DetailItem[] = [
  { label: "Perdata", value: "54 perkara" },
  { label: "Pidana", value: "71 perkara" },
  { label: "Permohonan", value: "23 perkara" },
];

export const surveyKpis: StatItem[] = [
  { label: "SKM", value: "92.8", helper: "Sangat baik" },
  { label: "IPK", value: "94.1", helper: "Integritas tinggi" },
  { label: "SPKP", value: "91.6", helper: "Layanan publik konsisten" },
];

export const surveyIndicators: DetailItem[] = [
  { label: "Kecepatan layanan", value: "93.4" },
  { label: "Kejelasan informasi", value: "94.2" },
  { label: "Ketersediaan petugas", value: "91.9" },
  { label: "Kenyamanan area", value: "90.8" },
];

export const contactDetails: DetailItem[] = [
  { label: "Alamat", value: siteSettings.address },
  { label: "Telepon", value: "(0543) 21012" },
  { label: "Email", value: "pn.tanahgrogot@gmail.com" },
  { label: "Jam Pelayanan", value: "Senin - Jumat, 08.00 - 16.00 WITA" },
];

export const unitContacts: ListItem[] = [
  {
    title: "PTSP",
    description: "Layanan front office dan permohonan informasi dasar.",
    meta: "0812-0000-1001",
  },
  {
    title: "Humas",
    description: "Koordinasi berita, dokumentasi, dan publikasi institusi.",
    meta: "0812-0000-1002",
  },
  {
    title: "Informasi",
    description: "Permintaan dokumen publik dan kanal keberatan informasi.",
    meta: "0812-0000-1003",
  },
];

export const footerSections = [
  {
    title: "Kontak, Alamat, dan Media Sosial",
    items: [
      siteSettings.address,
      siteSettings.phone,
      siteSettings.email,
      "Instagram • Facebook • Youtube",
    ],
  },
  {
    title: "Statistik Pengunjung • APH Links",
    items: [
      "1.284 pengunjung minggu ini",
      "SIPP • e-Court • PTSP Online",
      "Pengadilan Tinggi Kalimantan Timur",
      "Mahkamah Agung Republik Indonesia",
    ],
  },
];

export const dashboardSummary = {
  lastSync: "Hari ini, 09.42 WITA",
  approvals: "24",
};

export const dashboardMetrics: StatItem[] = [
  { label: "Konten terbit", value: "168", helper: "+12 minggu ini" },
  { label: "Media galeri", value: "432", helper: "video, foto, dokumen" },
  { label: "RSS & API", value: "Stabil", helper: "Badilum, MA, SIPP aktif" },
];

export const dashboardQuickActions: ListItem[] = [
  {
    title: "Tambah Berita",
    description: "Buat berita baru dengan media galeri",
    badge: "+",
  },
  {
    title: "Input Statistik",
    description: "Perbarui data perkara bulanan",
    badge: "↗",
  },
  {
    title: "Kelola Inovasi",
    description: "Atur banner dan urutan layanan",
    badge: "→",
  },
];

export const dashboardPublicationBars = [
  { label: "Berita", height: 72, tone: "maroon" },
  { label: "Pengumuman", height: 42, tone: "amber" },
  { label: "Layanan", height: 92, tone: "green" },
  { label: "Maklumat", height: 36, tone: "taupe" },
  { label: "Galeri", height: 64, tone: "orange" },
];

export const dashboardModules: ListItem[] = [
  { title: "Hero banner & tagline", badge: "Aktif" },
  { title: "Jadwal sidang (SIPP)", badge: "Perlu cek" },
  { title: "Survei SKM / IPK", badge: "Sinkron" },
];

export const dashboardReviews: ListItem[] = [
  {
    title: "Berita sidang terpadu",
    description: "Editor Humas • 08:10",
    badge: "Tinjau",
  },
  {
    title: "Inovasi layanan PTSP",
    description: "Admin IT • 09:25",
    badge: "Edit",
  },
  {
    title: "Maklumat 2026",
    description: "Sekretariat • 10:05",
    badge: "Publish",
  },
];

export const dashboardAudit: ListItem[] = [
  {
    title: "Menu layanan publik diperbarui",
    description: "10:41 • perubahan tersimpan",
  },
  {
    title: "12 foto kegiatan diunggah ke galeri",
    description: "09:58 • sinkron ke publik",
  },
  {
    title: "Statistik perkara Maret dipublikasikan",
    description: "08:44 • dashboard publik ikut berubah",
  },
];
