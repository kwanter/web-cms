"use client";

import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAdminResource } from "@/hooks/use-admin-resource";
import { adminRequest, adminUpdateSettings } from "@/lib/cms-admin-client";

const KEYS = [
  "accessibility_enabled",
  "accessibility_default_font_scale",
  "accessibility_default_contrast",
  "accessibility_default_motion",
  "accessibility_show_skip_links",
  "accessibility_show_reading_guide",
  "accessibility_show_focus_mode",
  "accessibility_show_dyslexia_font",
];

const defaults: Record<string, string> = {
  accessibility_enabled: "true",
  accessibility_default_font_scale: "1",
  accessibility_default_contrast: "normal",
  accessibility_default_motion: "system",
  accessibility_show_skip_links: "true",
  accessibility_show_reading_guide: "true",
  accessibility_show_focus_mode: "true",
  accessibility_show_dyslexia_font: "true",
};

function parseBool(value: string | undefined) {
  return value === "true" || value === "1";
}

export default function AccessibilitySettingsPage() {
  const [values, setValues] = useState<Record<string, string>>(defaults);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const { data: raw, loading } = useAdminResource<Record<string, Array<{ key: string; value: string }>>>(
    () => adminRequest<Record<string, Array<{ key: string; value: string }>>>("admin/settings"),
    [],
  );

  // Sync loaded settings into the editable form state.
  useEffect(() => {
    if (!raw) return;
    const next = { ...defaults };
    Object.values(raw).flat().forEach((setting) => {
      if (KEYS.includes(setting.key)) next[setting.key] = setting.value;
    });
    setValues(next);
  }, [raw]);

  const setValue = (key: string, value: string) => setValues((prev) => ({ ...prev, [key]: value }));
  const setBool = (key: string, value: boolean) => setValue(key, String(value));

  const save = async () => {
    setSaving(true);
    setMessage(null);
    try {
      await adminUpdateSettings(Object.fromEntries(KEYS.map((key) => [key, values[key] ?? defaults[key]])));
      setMessage("Pengaturan aksesibilitas berhasil disimpan.");
    } catch {
      setMessage("Gagal menyimpan pengaturan aksesibilitas.");
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <div className="h-64 w-full animate-pulse rounded-2xl bg-muted" />;

  return (
    <div className="cms-page operation-page accessibility-settings-page">
      <div className="operation-hero operation-hero--green">
        <div className="operation-hero__content">
          <p className="operation-hero__eyebrow">WCAG & inclusive UX</p>
          <h1>Aksesibilitas Website</h1>
          <p>Atur bantuan tampilan untuk pengunjung dengan disabilitas: ukuran teks, kontras, fokus, dan preferensi animasi.</p>
        </div>
        <div className="operation-hero__actions">
          <Button onClick={save} disabled={saving}>{saving ? "Menyimpan..." : "Simpan"}</Button>
        </div>
      </div>

      {message ? <p className="rounded-xl border bg-card px-4 py-3 text-sm" aria-live="polite">{message}</p> : null}

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_360px]">
        <Card>
          <CardHeader><CardTitle>Fitur utama</CardTitle></CardHeader>
          <CardContent className="space-y-5">
            <div className="flex items-center justify-between gap-4 rounded-xl border p-4">
              <div><Label htmlFor="accessibility_enabled">Aktifkan menu aksesibilitas</Label><p className="text-sm text-muted-foreground">Tampilkan tombol bantuan di website publik.</p></div>
              <input id="accessibility_enabled" className="h-5 w-5" type="checkbox" checked={parseBool(values.accessibility_enabled)} onChange={(e) => setBool("accessibility_enabled", e.target.checked)} />
            </div>

            <div className="grid gap-4 md:grid-cols-3">
              <div className="space-y-2"><Label htmlFor="font_scale">Ukuran teks default</Label><Input id="font_scale" type="number" min="0.875" max="1.5" step="0.05" value={values.accessibility_default_font_scale} onChange={(e) => setValue("accessibility_default_font_scale", e.target.value)} /></div>
              <div className="space-y-2"><Label htmlFor="contrast">Kontras default</Label><select id="contrast" className="h-10 w-full rounded-md border bg-background px-3" value={values.accessibility_default_contrast} onChange={(e) => setValue("accessibility_default_contrast", e.target.value)}><option value="normal">Normal</option><option value="high">Tinggi</option><option value="dark">Gelap</option><option value="yellow_black">Kuning hitam</option></select></div>
              <div className="space-y-2"><Label htmlFor="motion">Animasi default</Label><select id="motion" className="h-10 w-full rounded-md border bg-background px-3" value={values.accessibility_default_motion} onChange={(e) => setValue("accessibility_default_motion", e.target.value)}><option value="system">Ikuti perangkat</option><option value="reduce">Kurangi animasi</option></select></div>
            </div>

            {[
              ["accessibility_show_skip_links", "Skip link", "Bantu pengguna keyboard langsung menuju konten utama."],
              ["accessibility_show_reading_guide", "Reading guide", "Panduan baca visual untuk fokus ke baris teks."],
              ["accessibility_show_focus_mode", "Focus mode", "Perjelas indikator fokus keyboard."],
              ["accessibility_show_dyslexia_font", "Font ramah disleksia", "Izinkan pengunjung memilih font sistem yang lebih mudah dibaca."],
            ].map(([key, title, desc]) => (
              <div key={key} className="flex items-center justify-between gap-4 rounded-xl border p-4">
                <div><Label htmlFor={key}>{title}</Label><p className="text-sm text-muted-foreground">{desc}</p></div>
                <input id={key} className="h-5 w-5" type="checkbox" checked={parseBool(values[key])} onChange={(e) => setBool(key, e.target.checked)} />
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Preview</CardTitle></CardHeader>
          <CardContent>
            <div className="rounded-2xl border p-5" style={{ fontSize: `calc(1rem * ${values.accessibility_default_font_scale || 1})` }}>
              <p className="text-xs font-semibold uppercase text-muted-foreground">Contoh tampilan</p>
              <h2 className="mt-2 text-xl font-bold">Layanan Pengadilan Inklusif</h2>
              <p className="mt-2 text-sm text-muted-foreground">Pengunjung dapat memperbesar teks, menaikkan kontras, dan memakai navigasi keyboard dengan lebih nyaman.</p>
              <button className="mt-4 rounded-lg bg-primary px-4 py-2 text-primary-foreground">Contoh tombol fokus</button>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
