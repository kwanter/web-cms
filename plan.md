# Plan: Debug SIPP Schedule Sync — Data Tidak Masuk Database

**Date:** 2026-04-10

## Problem

User memilih tanggal di masa lalu di sync modal → klik Sinkronkan → data tidak masuk database. Tidak ada error yang jelas.

## Hypothesis (most likely → least likely)

1. **SIPP website tidak mengembalikan jadwal untuk tanggal lampau** — halaman `/list_jadwal_sidang` mungkin hanya menampilkan jadwal mendatang, bukan historis
2. **Frontend tidak mengirim date/month/year ke backend** — `syncSippSchedules()` dipanggil tanpa params, backend `sync()` ignore `$request`
3. **HTML parsing gagal untuk format tabel yang berbeda** — jadwal lampau mungkin punya format berbeda di HTML
4. **SIPP website mendukung filter tanggal** — tapi kita tidak pass param `date`/`bulan`/`tahun` ke URL

## Debug Steps

### Step 1: Cek apa yang SIPP website kembalikan

```bash
# Fetch HTML dari SIPP schedule URL untuk lihat struktur aktual
curl -s "https://sipp.pn-tanahgrogot.go.id/list_jadwal_sidang" | head -100
```

Lihat: apakah ada form filter tanggal? Apakah URL support query param?

### Step 2: Cek integration_runs table

```bash
php artisan tinker
# Lihat last sync run status
\App\Models\IntegrationRun::where('integration_name', 'sipp')->latest()->first();
```

Lihat: status (success/failed?), items_synced count, error_message

### Step 3: Cek apa frontend kirim params

Di `handleSync()`, frontend hanya panggil `syncSippSchedules()` tanpa argument.
`syncSippSchedules()` di `cms-admin-client.ts` → `adminRequest("admin/sipp-schedules/sync", { method: "POST" })` — tidak kirim body.

### Step 4: Tambah logging ke backend sync

Tambah `Log::info()` di `SippSyncService::sync()` untuk trace:
- URL yang di-fetch
- Response status code
- Jumlah rows yang di-parse
- Contoh cells yang di-extract

### Step 5: Test parsing secara manual

```bash
php artisan tinker
$service = app(\App\Support\Integrations\SippSyncService::class);
// Reflection untuk call extractRows
```

## Expected Outcome

Setelah debug, kita tahu:
- Apakah SIPP website support filter tanggal (GET/POST params)
- Berapa banyak rows yang di-extract dari HTML
- Apakah parsing gagal untuk format tertentu

## Possible Fixes (setelah diagnosis)

| Diagnosis | Fix |
|---|---|
| SIPP hanya return future schedules | Tidak bisa fix — ini limitasi SIPP website |
| Frontend tidak kirim date params | Pass `syncDate/syncMonth/syncYear` ke backend |
| Backend tidak pakai date params | Forward date ke SIPP URL query params |
| Parsing gagal | Fix regex/pattern di `extractRows()` |

## Affected Files

- `backend/app/Http/Controllers/Api/V1/Admin/AdminSippScheduleController.php` — debug logging
- `backend/app/Support/Integrations/SippSyncService.php` — debug logging + possible date param support
- `frontend/src/app/cms/dashboard/sipp-schedules/page.tsx` — pass date params to sync
- `frontend/src/lib/cms-admin-client.ts` — update `syncSippSchedules()` signature