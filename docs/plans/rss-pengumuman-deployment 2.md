# RSS Pengumuman Deployment Checklist

## Overview

RSS pengumuman dari Badilum dan MARI (via PT Yogyakarta proxy) ditampilkan sebagai widget di sidebar homepage. Data di-sync ke database via `RssItem`, expose via paginated API, dan dirender client-side.

---

## Perbedaan dari Kode Default

Beberapa konfigurasi disimpan di **database** (`settings` table) dan override nilai default di kode. Saat deployment ke server baru atau fresh DB, langkah-langkah ini perlu dijalankan.

---

## 1. Migration: Expand RSS URL Columns

Kolom `guid`, `link_url`, dan `summary` di tabel `rss_items` perlu kapasitas lebih besar karena URL dari Badilum/MARI > 255 karakter.

```bash
php artisan migrate
```

**File:** `database/migrations/2026_04_08_145631_expand_rss_item_url_columns.php`

**Changes:**
- `guid`: `VARCHAR(255)` → `VARCHAR(500)`
- `link_url`: `VARCHAR(255)` → `VARCHAR(500)`
- `summary`: `VARCHAR(500)` → `TEXT`

---

## 2. Database Settings: Update RSS Sources

`Setting::value()` membaca dari database **terlebih dahulu** sebelum fallback ke kode. Nilai lama di DB akan override konfigurasi kode.

Untuk fresh DB atau server baru, update via tinker:

```bash
php artisan tinker --execute="
App\Models\Setting::updateOrCreate(
    ['key' => 'rss_sources'],
    ['value' => json_encode([
        'Badilum Pengumuman' => 'https://rss.pt-yogyakarta.go.id/?badilumpengumuman',
        'MARI Pengumuman' => 'https://rss.pt-yogyakarta.go.id/?maripengumuman',
    ])]
);
echo 'Done';
"
```

Alternatif via Filament Admin:
- Buka **Settings** page di Filament admin
- Cari field `rss_sources` (ada di grup Integration)
- Simpan sebagai JSON object dengan key seperti di atas

**Pastikan server cron sudah aktif** — scheduler akan auto-sync hourly tanpa perlu manual command.

---

## 3. Initial Sync

Jalankan sync manual untuk populate data pertama kali:

```bash
php artisan integrations:sync-rss
```

Output sukses: `Synced X RSS items.`

---

## 4. Server Cron Setup

Scheduler otomatis (`integrations:sync-rss` → hourly) butuh cron entry di server:

```bash
* * * * * cd /path-to-project && php artisan schedule:run >> /dev/null 2>&1
```

Contoh path: `/var/www/web-cms`

Untuk cek schedule yang terdaftar:

```bash
php artisan schedule:list
```

---

## 5. Composer Dependency Baru

Migration menggunakan `doctrine/dbal` untuk `->change()` column modification. Pastikan sudah terinstall:

```bash
composer require doctrine/dbal
```

Sudah ada di `composer.json` project ini, tapi saat `composer install` di server baru akan ikut terinstall otomatis.

---

## API Endpoint

**Public RSS feed (paginated):**

```
GET /api/v1/public/rss?source=Badilum%20Pengumuman&page=1&per_page=10
```

Parameters:
- `source` — filter by source name (optional): `Badilum Pengumuman` atau `MARI Pengumuman`
- `page` — page number (default: 1)
- `per_page` — items per page (default: 10, max: 50)

Response:
```json
{
  "data": [
    {
      "id": 3,
      "source_name": "Badilum Pengumuman",
      "title": "Undangan FGD ...",
      "link_url": "https://badilum.mahkamahagung.go.id/...",
      "summary": "<table>...",
      "published_at": "2026-04-08T00:00:00+00:00"
    }
  ],
  "meta": {
    "total": 30,
    "per_page": 10,
    "current_page": 1,
    "last_page": 3,
    "has_more": true
  }
}
```

Cache: 5 menit (300 detik) per page+source combination.

---

## RSS Sources

| Source Name | URL |
|---|---|
| Badilum Pengumuman | `https://rss.pt-yogyakarta.go.id/?badilumpengumuman` |
| MARI Pengumuman | `https://rss.pt-yogyakarta.go.id/?maripengumuman` |

PT Yogyakarta server bertindak sebagai proxy — mengambil feed resmi dan menyediakan via RSS yang friendly untuk diserap.

---

## Files Changed / Created

### Backend
- `app/Http/Controllers/Api/V1/Public/RssController.php` — new paginated endpoint
- `app/Support/Integrations/IntegrationSettings.php` — updated default sources
- `routes/api.php` — added `/rss` route
- `database/migrations/2026_04_08_145631_expand_rss_item_url_columns.php` — new migration
- `composer.json` — added `doctrine/dbal`

### Frontend
- `src/components/rss-sidebar-widget.tsx` — client widget (sidebar compact, 5 items/page)
- `src/components/rss-widget.tsx` — full widget with filter tabs (reserved for `/pengumuman`)
- `src/lib/cms-client.ts` — added `getRssFeed()` + `ApiRssFeedResponse` type
- `src/components/public-pages.tsx` — replaced `SidebarStack` with `RssSidebarWidget`
- `src/app/globals.css` — RSS + sidebar RSS CSS

### Database
- `settings` table — `rss_sources` key updated

---

## Verify Widget Works

1. Buka homepage frontend (`http://localhost:3000`)
2. Cek sidebar section "RSS MA & Badilum"
3. Item harus tampil dengan pagination (◀ ▶)
4. Klik judul → buka link eksternal di tab baru

## Flush Cache (if needed)

Jika data tidak update setelah sync:

```bash
php artisan cache:clear
```

Widget membaca langsung dari DB (tidak via homepage cache), jadi ini jarang diperlukan.
