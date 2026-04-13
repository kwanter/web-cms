# PRD — Project Requirements Document

## 1. Overview
Pengadilan Negeri (PN) Tanah Grogot membutuhkan pembaruan sistem *website* dari platform WordPress lama menjadi sistem manajemen konten (CMS) berbasis *Headless* (Frontend terpisah dari Backend) yang modern, cepat, dan aman. Mengambil inspirasi dari PN Cibinong dan PN Karawang, website ini akan difokuskan pada pelayanan publik yang transparan, kemudahan akses informasi (seperti jadwal sidang, perkara, dan denda tilang), serta menyediakan fitur aksesibilitas bagi penyandang disabilitas (ramah difabel). Website ini juga akan menjadi portal utama yang menghubungkan masyarakat dengan berbagai aplikasi layanan Mahkamah Agung, inovasi lokal pengadilan, dan informasi setempat.

Sistem ini dirancang dengan fleksibilitas mirip WordPress, di mana terdapat pemisahan jelas antara **Posts** (konten dinamis seperti berita) dan **Pages** (konten statis seperti profil halaman), serta kemampuan kustomisasi menu navigasi secara dinamis. Bagi internal (Staff Humas dan Admin IT), sistem baru ini dirancang untuk memudahkan pengelolaan konten harian, berita, dan pengumuman dengan pengamanan tingkat tinggi serta rekam jejak aktivitas (Audit Log). Sistem ini juga memungkinkan Admin IT untuk mengelola konfigurasi teknis, akses pengguna, struktur menu, serta kustomisasi tampilan (warna, footer, dan statistik) secara terpisah dari konten publik.

Website ini akan mengintegrasikan data eksternal seperti Jadwal Sidang (SIPP), RSS Berita (MA & Badilum), serta menampilkan informasi statis penting seperti Maklumat Pelayanan (dalam format Gambar) dan Prestasi Pengadilan. Tampilan halaman depan (Homepage) akan diperkaya dengan elemen interaktif seperti Slider Aplikasi, Tab Menu Berita, Galeri Video YouTube, dan **Visualisasi Statistik Perkara**. Sidebar akan dirancang interaktif dengan fitur **Slider Informasi** (Jam Kerja & Catatan), widget **Hasil Survei**, serta **Banner Slider Inovasi Pengadilan** yang dapat digeser dan diklik. Seluruh infrastruktur (Frontend & Backend) akan di-*deploy* dalam satu server VPS yang dikelola menggunakan web server Apache.

## 2. Requirements
- **Migrasi Data:** Seluruh data yang ada pada website PN Tanah Grogot yang saat ini menggunakan CMS WordPress harus dimigrasikan dengan aman ke sistem database baru.
- **Autentikasi:** Sistem login khusus untuk admin menggunakan kombinasi NIP (Nomor Induk Pegawai) dan Password. Terdapat dua level akses: **Admin IT (Super Admin)** untuk konfigurasi sistem, manajemen pengguna, menu, dan kustomisasi tampilan, serta **Staff Humas** untuk pengelolaan konten publik (Posts & Pages).
- **Keamanan:** Wajib mengimplementasikan Sertifikat SSL/HTTPS, sistem *Backup* data harian secara otomatis, dan *Log Audit* untuk melacak setiap perubahan data oleh admin.
- **Pencarian Data:** Memiliki fungsi pencarian global berbasis kata kunci (*keyword*) untuk memudahkan masyarakat mencari berita, pengumuman, halaman, atau informasi perkara.
- **Aksesibilitas & Komunikasi:** Menyediakan menu aksesibilitas (pengaturan ukuran teks, kontras) dan tombol *widget* WhatsApp (WA) terintegrasi untuk layanan bantuan langsung.
- **Manajemen Navigasi:** Admin dapat membuat, mengedit, dan menyusun struktur menu serta submenu secara dinamis (hirarkis) melalui panel administrasi.
- **Integrasi Eksternal:**
  - **Jadwal Sidang:** Mengambil data otomatis dari laman SIPP PN Tanah Grogot (`https://sipp.pn-tanahgrogot.go.id/list_jadwal_sidang`).
  - **RSS Feed:** Menarik berita terbaru dari RSS Mahkamah Agung dan Dirjen Badilum untuk ditampilkan di website.
  - **YouTube:** Mengambil daftar video terbaru dari kanal YouTube resmi pengadilan untuk ditampilkan di halaman depan.
- **Kustomisasi:** Admin dapat mengubah warna tema utama website, konten teks/footer (termasuk link APH, Kontak, Peta), dan struktur menu melalui panel administrasi tanpa mengubah kode.
- **Statistik Pengunjung:** Sistem harus mencatat dan menampilkan statistik pengunjung (Total, Hari Ini, Minggu Ini, Bulan Ini) di bagian footer website.
- **Statistik Perkara & Survei:** Sistem harus mampu menampilkan visualisasi statistik perkara (Pidana/Perdata) per periode dan hasil survei (SKM, IPK, SPKP) yang dapat dikelola admin.
- **Manajemen Inovasi (Banner Slider):** Sistem harus memiliki fitur khusus untuk mengelola dan menampilkan inovasi lokal pengadilan di sidebar halaman depan dalam format **Banner Slider** yang dapat digeser dan diklik.
- **Maklumat Pelayanan (Format Gambar):** Sistem harus menampilkan Maklumat Pelayanan Publik dan Maklumat Pelayanan Informasi Publik di halaman depan dalam format **Gambar** (bukan teks biasa) untuk keaslian dokumen.
- **Infrastruktur:** Frontend (Next.js) dan Backend (Laravel) harus berada dalam satu server VPS yang sama, dengan Apache sebagai web server utama.

## 3. Core Features
Fitur akan dibagi menjadi dua sisi: **Halaman Publik (Masyarakat)** dan **Halaman Admin (Staff Humas & Admin IT)**.

**Untuk Publik (Pengunjung Internal & Eksternal):**
- **Navigasi Dinamis:** Menu utama dan submenu ditampilkan sesuai konfigurasi yang diatur admin (mirip WordPress Menu).
- **Beranda Informatif & Tagline:** Menampilkan *tagline* resmi PN Tanah Grogot dan *banner* informasi penting.
- **Portal Perkara & Tilang:** Akses cepat ke Info Sidang, Cek Perkara, dan Pengecekan Denda Tilang.
- **Integrasi Jadwal Sidang (SIPP):** Widget atau section khusus yang menampilkan jadwal sidang terbaru yang ditarik otomatis dari sumber SIPP PN Tanah Grogot.
- **Section Informasi Khusus:**
  - **Lelang Barang & Jasa:** Informasi terkait lelang aset pengadilan.
  - **Relaas Panggilan Sidang:** Pengumuman resmi panggilan sidang.
  - **Prestasi PN Tanah Grogot:** Menampilkan pencapaian dan penghargaan yang diraih pengadilan.
  - **Maklumat Pelayanan (Gambar):** Menampilkan gambar dokumen resmi **Maklumat Pelayanan Publik** dan **Maklumat Pelayanan Informasi Publik** (bukan teks biasa) yang dapat diklik untuk memperbesar (lightbox).
- **Pusat Informasi (Tab Menu):**
  - Navigasi berbasis **Tab** di halaman depan untuk切换 antara **Berita**, **Pengumuman**, dan **Relaas Panggilan Sidang** tanpa reload halaman penuh.
- **Slider Daftar Aplikasi:**
  - Carousel/Slider interaktif yang menampilkan ikon dan link ke aplikasi-aplikasi resmi Mahkamah Agung dan inovasi aplikasi internal PN Tanah Grogot.
- **Galeri Video YouTube:**
  - Section khusus yang menampilkan daftar video terbaru dari kanal YouTube resmi Pengadilan Negeri Tanah Grogot (embed player).
- **RSS Feed Eksternal:** Widget berita yang menampilkan update terbaru dari Mahkamah Agung dan Dirjen Badilum.
- **Statistik Perkara (Visualisasi):**
  - Section khusus di halaman depan yang menampilkan grafik atau tabel statistik perkara (Pidana & Perdata) berdasarkan klasifikasinya per periode tertentu.
- **Sidebar Interaktif:**
  - **Slider Jam Kerja & Catatan:** Widget sidebar yang dapat digeser (*slider*) untuk bergantian menampilkan informasi "Jam Kerja & Jam Pelayanan" dan "Catatan Tambahan" (informasi fleksibel dari admin).
  - **Widget Hasil Survei:** Menampilkan link atau ringkasan hasil Survei Kepuasan Masyarakat (SKM), Indeks Persepsi Korupsi (IPK), dan Survei Persepsi Kualitas Pelayanan (SPKP).
  - **Banner Slider Inovasi Pengadilan:** Menampilkan daftar inovasi internal PN Tanah Grogot dalam format **Banner Gambar** yang dapat digeser (swipe) dan diklik (clickable) untuk mengakses layanan tersebut.
  - **Widget Pengumuman & Prestasi:** Tampilan singkat pengumuman terbaru dan prestasi pengadilan di sidebar.
- **Fitur Bantuan:** Tombol *chat* WhatsApp melayang (*floating*) dan panel Aksesibilitas.
- **Footer Lengkap:**
  - **Statistik Pengunjung:** Menampilkan jumlah total pengunjung, pengunjung hari ini, minggu ini, dan bulan ini.
  - **Link APH Lain:** Daftar tautan ke instansi Aparat Penegak Hukum lainnya (Kejaksaan, Kepolisian, dll).
  - **Hubungi Kami:** Informasi kontak resmi (Email, Telepon).
  - **Lokasi Pengadilan:** Integrasi peta (Google Maps Embed) menunjukkan lokasi kantor pengadilan.
  - **Informasi Hak Cipta & Sosial Media:** Teks footer dinamis dan link sosial media.

**Untuk Admin (CMS Dashboard):**
- **Manajemen Konten Posts (CRUD):** (Akses: Staff Humas & Admin IT)
  - Khusus untuk konten dinamis seperti Berita, Pengumuman, Prestasi, Maklumat, Lelang, Relaas.
  - Mendukung unggahan **multiple images** (banyak gambar) dan **video** (baik upload file langsung maupun link embed seperti YouTube).
  - **Sync Gallery:** Opsi untuk menyinkronkan gambar yang diupload pada postingan berita agar otomatis muncul di modul Galeri Foto/Video.
  - **Editor Lanjutan + Live Preview:** Menggunakan *Rich Text Editor (WYSIWYG)* yang mendukung pembuatan **Tabel**, penyisipan Media, dan pemformatan teks kompleks. Dilengkapi tombol **"Live Preview"** untuk melihat tampilan konten secara real-time sebelum dipublikasikan.
- **Manajemen Halaman Pages (CRUD):** (Akses: Staff Humas & Admin IT)
  - Khusus untuk konten statis yang memiliki URL khusus (contoh: "Profil Pengadilan", "Visi Misi").
  - Dapat memiliki struktur submenu sendiri jika dikonfigurasi dalam menu navigasi.
  - Menggunakan *Rich Text Editor (WYSIWYG)* yang sama dengan Posts (mendukung Tabel, Media, Format Kompleks) + **Live Preview**.
- **Manajemen Aplikasi & Inovasi:** (Akses: Staff Humas & Admin IT)
  - Mengelola daftar aplikasi dan inovasi pengadilan.
  - Admin dapat menambahkan entri baru dengan kategori 'Inovasi Internal' yang khusus ditampilkan pada widget sidebar.
  - **Upload Banner:** Admin wajib mengunggah **Gambar Banner** khusus untuk inovasi yang akan ditampilkan di sidebar slider, selain ikon biasa.
  - Mengatur urutan tampilan dan visibilitas pada slider homepage atau sidebar.
- **Menu & Submenu Builder:** (Akses: Admin IT)
  - Fitur untuk membuat struktur navigasi website secara dinamis.
  - Kemampuan *drag-and-drop* atau pengaturan hirarki (Parent-Child) untuk menu dan submenu.
  - Menautkan menu ke Posts, Pages, atau URL eksternal.
- **Manajemen Pengguna & Konfigurasi Sistem:** (Akses: Admin IT) Kelola data pengguna (Tambah/Edit NIP Admin), reset password, dan konfigurasi teknis website.
- **Kustomisasi Tampilan & Footer:** (Akses: Admin IT)
  - **Theme Color:** Mengubah warna utama (primary color) website secara dinamis.
  - **Footer Settings:** Mengedit teks hak cipta, link sosial media, informasi kontak (Hubungi Kami), daftar Link APH, dan kode embed Peta Lokasi.
  - **Jam Kerja & Catatan Sidebar:** Mengkonfigurasi teks jam kerja, jam pelayanan, dan **Catatan Tambahan** yang akan muncul pada widget slider di sidebar.
  - **Maklumat Image Upload:** Mengunggah file gambar khusus untuk Maklumat Pelayanan Publik dan Maklumat Pelayanan Informasi Publik yang akan tampil di homepage.
- **Manajemen Statistik Perkara:** (Akses: Staff Humas & Admin IT)
  - Input data statistik perkara (Pidana/Perdata) berdasarkan klasifikasi dan periode (Bulanan/Tahunan) untuk ditampilkan di halaman depan (grafik/tabel).
- **Manajemen Hasil Survei:** (Akses: Staff Humas & Admin IT)
  - Input data atau link hasil survei (SKM, IPK, SPKP) beserta periode survei untuk ditampilkan di widget sidebar.
- **Manajemen Tagline & Pengaturan Umum:** (Akses: Staff Humas & Admin IT) Fitur untuk mengubah *tagline* dan informasi dasar website.
- **Log Audit:** Halaman khusus untuk merekam siapa (NIP berapa) melakukan perubahan apa dan kapan.

## 4. User Flow

**Skenario 1: Masyarakat Pencari Informasi (Tamu)**
1. Pengunjung membuka website PN Tanah Grogot.
2. Pengunjung dengan disabilitas netra/low-vision dapat mengklik tombol "Aksesibilitas" untuk menyesuaikan tampilan.
3. Pengunjung melihat **Sidebar Interaktif**:
   - Menggeser (*slide*) widget untuk melihat "Jam Kerja & Pelayanan" atau "Catatan Tambahan".
   - Melihat widget "Hasil Survei" (SKM, IPK, SPKP) dan mengklik link untuk detail survei.
   - Melihat **Banner Slider Inovasi Pengadilan**, menggeser banner, dan mengklik banner untuk mengakses layanan inovasi.
   - Melihat sekilas "Pengumuman" dan "Prestasi" terbaru.
4. Di Halaman Depan, pengunjung dapat melihat **Slider Aplikasi** untuk mengakses layanan digital dengan cepat.
5. Pengunjung melihat **Visualisasi Statistik Perkara** (Grafik/Tabel) untuk mengetahui transparansi data perkara Pidana dan Perdata.
6. Pengunjung menggunakan **Tab Menu** untuk berpindah antara melihat Berita, Pengumuman, atau Relaas Panggilan Sidang.
7. Pengunjung dapat menonton video kegiatan pengadilan melalui **Section Video YouTube**.
8. Pengunjung menggunakan navigasi menu (yang telah dikustomasi admin) untuk mengakses Halaman Statis (Pages) atau Daftar Berita (Posts).
9. Pengunjung menggunakan fitur pencarian dengan mengetik kata kunci, ATAU melihat daftar "Jadwal Sidang (SIPP)", "Lelang", atau "Relaas Panggilan Sidang".
10. Pengunjung dapat membaca berita terbaru dari MA/Bagilum melalui widget RSS di halaman depan.
11. Pengunjung melihat **Section Maklumat Pelayanan** yang menampilkan **Gambar Dokumen** resmi (Maklumat Publik & Informasi Publik).
12. Di bagian bawah halaman (Footer), pengunjung dapat melihat Statistik Pengunjung, Link APH lain, Informasi Kontak, dan Peta Lokasi.
13. Jika pengunjung butuh bantuan lebih lanjut, mereka mengklik tombol WhatsApp untuk langsung terhubung dengan nomor layanan PTSP/Humas.

**Skenario 2: Staff Humas Mengelola Berita, Halaman & Data (Admin)**
1. Staff Humas membuka halaman admin (misal: `admin.pn-tanahgrogot.go.id`).
2. Login menggunakan **NIP** dan **Password**.
3. Masuk ke Dashboard:
   - Untuk Berita: Memilih menu "Posts" > "Tambah Berita".
   - Untuk Halaman Statis: Memilih menu "Pages" > "Tambah Halaman".
   - Untuk Inovasi: Memilih menu "Aplikasi & Inovasi" > "Tambah Inovasi".
   - Untuk Statistik Perkara: Memilih menu "Data Perkara" > "Input Statistik".
   - Untuk Survei: Memilih menu "Survei" > "Input Hasil Survei".
4. Menulis konten menggunakan **Editor WYSIWYG** (menyertakan Tabel, Gambar, Video).
5. Klik tombol **"Live Preview"** untuk memastikan tampilan konten sesuai sebelum diterbitkan.
6. Untuk Berita: Mengunggah **multiple foto** dan **video**, serta mencentang opsi "Tampilkan di Galeri" jika ingin foto masuk ke galeri publik.
7. Untuk Inovasi: Mengisi Judul, Deskripsi, Link, Upload **Banner Gambar** (untuk sidebar slider), Upload Icon, dan memilih kategori 'Inovasi Internal'.
8. Untuk Statistik & Survei: Mengisi form periode, kategori, dan nilai/link hasil.
9. Menekan "Publikasikan" atau "Simpan".
10. Sistem secara otomatis menyimpan rekaman aktivitas ini ke dalam *Log Audit*.

**Skenario 3: Admin IT Mengelola Sistem, Menu & Tampilan (Super Admin)**
1. Admin IT membuka halaman admin melalui jalur khusus.
2. Login menggunakan **NIP** dan **Password** (dengan role 'admin_it').
3. Masuk ke Dashboard, memilih menu "Appearance" > "Menus".
4. Membuat struktur menu baru, menentukan parent/submenu, dan menautkan ke Pages/Posts/URL eksternal.
5. Masuk ke menu "Pengaturan Tampilan" untuk mengubah warna tema utama.
6. Masuk ke menu "Pengaturan Footer" untuk mengupdate:
   - Statistik (reset manual jika perlu, atau otomatis).
   - Daftar Link APH.
   - Informasi Kontak (Hubungi Kami).
   - Embed Code Peta Lokasi.
7. Masuk ke menu "Pengaturan Sidebar" untuk mengupdate:
   - Teks Jam Kerja & Jam Pelayanan.
   - **Catatan Tambahan** (untuk fitur slider sidebar).
8. Masuk ke menu "Pengaturan Maklumat" untuk mengunggah **Gambar Dokumen** Maklumat Pelayanan Publik dan Informasi Publik.
9. Mengupdate konfigurasi Statistik Perkara, Survei, atau Daftar Inovasi jika diperlukan overrides.
10. Sistem menyimpan konfigurasi ke database dan langsung diterapkan di website publik.
11. Sistem mencatat aktivitas konfigurasi ini ke dalam *Log Audit*.

## 5. Architecture
Sistem ini menggunakan pendekatan *Headless Architecture* dalam satu lingkungan server. *Frontend* (Next.js) bertugas mengatur tampilan untuk pengunjung dengan cepat (SSR/SSG), sedangkan *Backend API* (Laravel) menangani logika bisnis, koneksi *database*, dan panel admin CMS. Keduanya akan di-*deploy* di **satu server VPS** yang sama. Web server **Apache** akan dikonfigurasi sebagai *Reverse Proxy* untuk meneruskan permintaan ke aplikasi Next.js dan juga menangani permintaan PHP untuk Laravel. Script pelacak pengunjung akan berjalan di sisi Frontend (mengirim data ke Backend) atau melalui log analysis yang diproses Backend.

```mermaid
flowchart TD
    subgraph Publik ["Akses Publik"]
        U([Masyarakat / Pengunjung])
    end

    subgraph Internal ["Akses Internal"]
        A([Staff Humas / Admin IT])
    end

    subgraph VPS_Server ["Single VPS Server (Apache)"]
        subgraph Frontend ["Frontend Process"]
            N[Next.js App\nWeb Publik Utama\nUI/UX, Aksesibilitas, WA, RSS Widget\nSlider, Tabs, Video, Footer Stats\nCase Stats Chart, Sidebar Slider, Innovation Banner]
        end

        subgraph Backend ["Backend Process"]
            L[Laravel App\nREST API & CMS Admin Panel\nSIPP Fetcher, RSS Aggregator, YouTube Fetcher\nVisitor Tracker, Audit Log\nCase Stats, Survey & Innovation Manager\nMaklumat Image Handler]
        end

        subgraph DatabaseLayer ["Sistem Basis Data"]
            DB[(MySQL Database)]
            Bck[Cron Job\nDaily Backup]
        end
        
        Apache[Apache Web Server\nReverse Proxy & PHP Handler]
    end

    subgraph External ["Layanan Eksternal"]
        SIPP[SIPP PN Tanah Grogot]
        RSS[RSS MA & Badilum]
        YT[YouTube API/Embed]
    end

    U -->|URL Web PN| Apache
    A -->|Akses Panel CMS via NIP| Apache
    Apache -->|Proxy Pass| N
    Apache -->|PHP Request| L
    N <-->|Request/Fetch Data via API| L
    N -->|Track Visitor| L
    L <-->|Query Data & Simpan Audit Log| DB
    L -->|Fetch Jadwal| SIPP
    L -->|Fetch Berita| RSS
    L -->|Fetch Video| YT
    Bck -.->|Dump & Save| DB
```

## 6. Database Schema
Berikut adalah tabel/koleksi utama yang dibutuhkan untuk menjalankan fungsionalitas CMS ini. *(Catatan: Data perkara/sidang biasanya ditarik dari API/Iframe sistem SIPP pusat, namun di sini disediakan tabel layanan pendukung)*.

**Daftar Tabel Utama:**
- `users`: Menyimpan data admin (Staff Humas & Admin IT). Kolom: `id`, `nip` (unik), `password`, `name`, `role` (nilai: 'admin_it' atau 'staff_humas').
- `posts`: Menyimpan artikel Berita, Pengumuman, dan konten statis (Pages). Kolom: `id`, `title`, `slug`, `content`, `post_type` (nilai: 'post' untuk berita/dinamis, 'page' untuk halaman statis), `type_category` (nilai: 'berita', 'pengumuman', 'prestasi', 'maklumat', 'lelang', 'relaas' jika post_type='post'), `author_id`, `published_at`, `video_url` (nullable), `sync_to_gallery` (boolean).
- `post_media`: Menyimpan relasi media gambar/galeri untuk setiap postingan (mendukung multiple upload). Kolom: `id`, `post_id`, `file_path`, `media_type` (image/video), `order`.
- `menus`: Menyimpan struktur navigasi website. Kolom: `id`, `parent_id` (nullable, untuk submenu), `label` (nama menu), `url` (tautan), `target` (blank/self), `order` (urutan tampilan), `menu_location` (contoh: 'header', 'footer').
- `applications`: Menyimpan daftar aplikasi (MA, Lokal, & Inovasi) untuk Slider dan Widget Sidebar. Kolom: `id`, `name`, `description`, `url_link`, `icon_path`, `banner_path` (gambar banner khusus untuk slider sidebar inovasi), `category` (Mahkamah Agung/PN/Layanan/**Inovasi Internal**), `location` (slider_homepage/sidebar), `order`, `is_active` (boolean).
- `galleries`: Menyimpan aset foto kegiatan umum (bisa otomatis dari posts atau upload manual). Kolom: `id`, `title`, `image_path`, `source_post_id` (nullable, jika berasal dari posts), `created_at`.
- `settings`: Menyimpan pengaturan dinamis website. Kolom: `key` (unik), `value`. Contoh key: `tagline`, `wa_number`, `survey_link`, `theme_color`, `footer_contact`, `footer_aph_links` (JSON), `footer_map_embed`, `office_hours_text`, `sidebar_notes` (Catatan Tambahan untuk slider), `maklumat_publik_image` (Path gambar maklumat publik), `maklumat_ip_image` (Path gambar maklumat informasi publik).
- `case_statistics`: Menyimpan data statistik perkara untuk visualisasi homepage. Kolom: `id`, `period` (contoh: '2023-10'), `case_type` (Pidana/Perdata), `classification` (Klasifikasi perkara), `count` (Jumlah), `created_at`.
- `surveys`: Menyimpan data hasil survei untuk widget sidebar. Kolom: `id`, `survey_type` (SKM/IPK/SPKP), `period`, `score` (Nilai), `link_detail` (URL laporan), `created_at`.
- `visitor_stats`: Menyimpan statistik kunjungan pengunjung. Kolom: `id`, `date`, `count`, `type` (daily, monthly, total_accumulator).
- `audit_logs`: Menyimpan rekam jejak aktivitas admin untuk keamanan. Kolom: `id`, `user_id`, `action_type` (create/update/delete), `module`, `ip_address`, `created_at`.

**Entity Relationship Diagram (ERD):**

```mermaid
erDiagram
    USERS ||--o{ POSTS : "creates/authors"
    USERS ||--o{ AUDIT_LOGS : "generates"
    POSTS ||--o{ POST_MEDIA : "has media"
    POSTS ||--o| GALLERIES : "syncs to (optional)"
    MENUS ||--o| MENUS : "parent/child hierarchy"
    
    USERS {
        int id PK
        string nip UK
        string password
        string name
        string role "admin_it | staff_humas"
    }
    
    POSTS {
        int id PK
        string title
        string slug
        text content
        string post_type "post | page"
        string type_category "berita | pengumuman | prestasi | ..."
        int author_id FK
        datetime published_at
        string video_url "nullable"
        boolean sync_to_gallery
    }

    POST_MEDIA {
        int id PK
        int post_id FK
        string file_path
        string media_type "image | video"
        int order
    }

    MENUS {
        int id PK
        int parent_id FK "nullable"
        string label
        string url
        string target
        int order
        string menu_location
    }
    
    APPLICATIONS {
        int id PK
        string name
        text description
        string url_link
        string icon_path
        string banner_path "nullable (for sidebar slider)"
        string category "MA | PN | Layanan | Inovasi Internal"
        string location "slider_homepage | sidebar"
        int order
        boolean is_active
    }

    GALLERIES {
        int id PK
        string title
        string image_path
        int source_post_id FK "nullable"
        datetime created_at
    }

    SETTINGS {
        string key PK
        text value
    }

    CASE_STATISTICS {
        int id PK
        string period
        string case_type "Pidana | Perdata"
        string classification
        int count
        datetime created_at
    }

    SURVEYS {
        int id PK
        string survey_type "SKM | IPK | SPKP"
        string period
        string score
        string link_detail
        datetime created_at
    }

    VISITOR_STATS {
        int id
        date date
        int count
        string type "daily | monthly | total"
        datetime updated_at
    }

    AUDIT_LOGS {
        int id PK
        int user_id FK
        string action_type
        string module
        string ip_address
        datetime created_at
    }
```

## 7. Tech Stack
Berikut adalah rekomendasi teknologi sesuai dengan kebutuhan yang telah ditentukan:

- **Frontend (Tampilan Publik):** Next.js (React Framework). Unggul dalam performa, *Search Engine Optimization* (SEO), dan kecepatan muat halaman. Mendukung fitur interaktif seperti Slider, Tab Menu, Embed Video, dan Visualisasi Grafik (menggunakan library seperti Chart.js atau Recharts untuk Statistik Perkara). Mendukung fitur *Swipe* untuk banner slider inovasi.
- **Frontend Styling:** Tailwind CSS dipadukan dengan *shadcn/ui* untuk membangun antarmuka publik yang bersih, elegan, dan memastikan standar aksesibilitas terpenuhi dengan mudah. Mendukung dinamisasi warna tema melalui konfigurasi CSS Variables.
- **Backend (API & CMS Admin):** Laravel (PHP Framework). Tangguh dengan fitur bawaan untuk keamanan, manajemen modul (CRUD), pembuatan *RESTful API*, dan penjadwalan tugas (Cron) untuk RSS, SIPP, YouTube fetching, serta analisis log pengunjung. Mendukung manajemen upload gambar (Maklumat & Banner Inovasi).
- **Database:** MySQL. Relasional, stabil, dan sangat cocok dipadukan dengan Laravel (Eloquent ORM).
- **Infrastruktur & Deployment:** 
  - **Server:** **Single VPS (Virtual Private Server)**. Frontend (Next.js) dan Backend (Laravel) berjalan dalam satu mesin virtual.
  - **Web Server Manager:** **Apache**. Digunakan sebagai web server utama. Apache dikonfigurasi sebagai *Reverse Proxy* untuk meneruskan traffic ke aplikasi Next.js (yang berjalan pada port tertentu) dan juga menangani permintaan PHP untuk Laravel (via mod_php atau proxy ke php-fpm).
  - **SSL Certificate:** Let's Encrypt (Gratis, HTTPS otomatis).
  - **Script Keamanan & Statistik:** Shell script (bash) dipasang di *Cron Job* VPS untuk mengeksekusi *Daily Database Backup*. Dilengkapi konfigurasi di Laravel untuk mencatat *Audit Logs* dan mengagregasi data *Visitor Stats*, *Case Statistics*, *Surveys*, dan *Innovations*.
  - **Editor:** Menggunakan library WYSIWYG canggih (seperti TinyMCE atau CKEditor) yang terintegrasi pada panel admin untuk mendukung fitur Tabel, Media, formatting kompleks, dan **Live Preview**.