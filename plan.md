# Plan: Redesain Widget Survei Sidebar Homepage

**Date:** 2026-04-10

## Objective

Mengganti `SidebarStack` generic untuk section survei dengan komponen kustom `SurveySidebarWidget` yang menampilkan skor tiap jenis survei (SKM, IPK, SPKP) secara visual — badge skor besar, warna aksen per jenis, dan strip kiri berwarna.

## Look & Feel (dari screenshot)
- Container utama: latar beige hangat (`#FBF5E6`), rounded
- Tiap kartu survei: putih, rounded, **strip kiri berwarna** mengikuti jenis survei
- Warna aksen per jenis:
  - **SKM** → hijau (`#15743b`)
  - **IPK** → biru tua
  - **SPKP** → ungu/abu
- Layout dalam kartu: 3 kolom — [akronim] [skor + ringkasan] [periode]
- Tipografi: akronim kecil, skor besar bold, periode kanan atas

## Affected Files / Areas

- `frontend/src/components/public-pages.tsx` — tambahkan `SurveySidebarWidget`, ganti `SidebarStack` di `HomePage`
- `frontend/src/app/globals.css` — tambahkan `.survey-widget*` CSS classes

## Steps

- [ ] 1. Tambahkan CSS `.survey-widget*` di `globals.css` (container beige, card styling, accent strip, 3-column layout)
- [ ] 2. Buat component `SurveySidebarWidget` di `public-pages.tsx` — render tiap survei dengan warna aksen berdasarkan `survey_type`
- [ ] 3. Ganti `<SidebarStack title="Survei" items={data.surveyItems} />` dengan `<SurveySidebarWidget items={data.surveyItems} />` di `HomePage`
- [ ] 4. Verifikasi tampilan dan responsiveness

## Decisions & Constraints

- Widget menampilkan maksimal 3 survei (sesuai data existing)
- Warna aksen di-hardcode per `survey_type` lowercase: skm/ipk/spkp
- Tidak mengubah struktur data `surveyItems` dari API

## Out of Scope

- Halaman `/survei` terpisah redesign — hanya sidebar widget homepage
- Backend changes