"use client";

import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAdminResource } from "@/hooks/use-admin-resource";
import { adminRequest, adminUpdateSettings } from "@/lib/cms-admin-client";

const KEYS = ["tts_enabled", "tts_provider", "tts_default_voice", "tts_default_rate", "tts_default_pitch", "tts_hover_enabled", "tts_hover_delay_ms", "tts_selection_enabled", "tts_max_chars", "tts_ignore_selectors"];

const defaults: Record<string, string> = {
  tts_enabled: "true",
  tts_provider: "browser",
  tts_default_voice: "",
  tts_default_rate: "1",
  tts_default_pitch: "1",
  tts_hover_enabled: "false",
  tts_hover_delay_ms: "700",
  tts_selection_enabled: "true",
  tts_max_chars: "300",
  tts_ignore_selectors: JSON.stringify([".accessibility-widget", "input", "textarea", "select", "button", "[data-no-tts]"], null, 2),
};

function parseBool(value: string | undefined) { return value === "true" || value === "1"; }

export default function TextToSpeechSettingsPage() {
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
      if (KEYS.includes(setting.key)) next[setting.key] = setting.key === "tts_ignore_selectors" ? JSON.stringify(JSON.parse(setting.value || "[]"), null, 2) : setting.value;
    });
    setValues(next);
  }, [raw]);

  const setValue = (key: string, value: string) => setValues((prev) => ({ ...prev, [key]: value }));
  const setBool = (key: string, value: boolean) => setValue(key, String(value));

  const save = async () => {
    setSaving(true); setMessage(null);
    try {
      JSON.parse(values.tts_ignore_selectors || "[]");
      await adminUpdateSettings(Object.fromEntries(KEYS.map((key) => [key, values[key] ?? defaults[key]])));
      setMessage("Pengaturan text to speech berhasil disimpan.");
    } catch {
      setMessage("Gagal menyimpan. Pastikan daftar selector berbentuk JSON array.");
    } finally { setSaving(false); }
  };

  const testVoice = () => {
    if (!("speechSynthesis" in window) || !("SpeechSynthesisUtterance" in window)) {
      setMessage("Browser ini belum mendukung text to speech."); return;
    }
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance("Contoh suara text to speech Pengadilan Negeri Tanah Grogot.");
    utterance.lang = "id-ID"; utterance.rate = Number(values.tts_default_rate) || 1; utterance.pitch = Number(values.tts_default_pitch) || 1;
    window.speechSynthesis.speak(utterance);
  };

  if (loading) return <div className="h-64 w-full animate-pulse rounded-2xl bg-muted" />;

  return (
    <div className="cms-page operation-page text-to-speech-settings-page">
      <div className="operation-hero operation-hero--amber">
        <div className="operation-hero__content">
          <p className="operation-hero__eyebrow">Speech assistance</p>
          <h1>Text to Speech</h1>
          <p>Atur pembaca suara untuk teks yang dipilih atau teks yang disentuh kursor di website publik.</p>
        </div>
        <div className="operation-hero__actions"><Button variant="outline" onClick={testVoice}>Tes suara</Button><Button onClick={save} disabled={saving}>{saving ? "Menyimpan..." : "Simpan"}</Button></div>
      </div>
      {message ? <p className="rounded-xl border bg-card px-4 py-3 text-sm" aria-live="polite">{message}</p> : null}

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_360px]">
        <Card><CardHeader><CardTitle>Perilaku pembaca suara</CardTitle></CardHeader><CardContent className="space-y-5">
          <div className="flex items-center justify-between gap-4 rounded-xl border p-4"><div><Label htmlFor="tts_enabled">Aktifkan text to speech</Label><p className="text-sm text-muted-foreground">Pengunjung tetap bisa mematikan dari widget publik.</p></div><input id="tts_enabled" className="h-5 w-5" type="checkbox" checked={parseBool(values.tts_enabled)} onChange={(e) => setBool("tts_enabled", e.target.checked)} /></div>
          <div className="flex items-center justify-between gap-4 rounded-xl border p-4"><div><Label htmlFor="tts_selection_enabled">Baca teks yang dipilih</Label><p className="text-sm text-muted-foreground">Tampilkan tombol “Dengarkan pilihan” setelah blok teks.</p></div><input id="tts_selection_enabled" className="h-5 w-5" type="checkbox" checked={parseBool(values.tts_selection_enabled)} onChange={(e) => setBool("tts_selection_enabled", e.target.checked)} /></div>
          <div className="flex items-center justify-between gap-4 rounded-xl border p-4"><div><Label htmlFor="tts_hover_enabled">Baca saat hover</Label><p className="text-sm text-muted-foreground">Gunakan delay agar tidak mengganggu pengunjung.</p></div><input id="tts_hover_enabled" className="h-5 w-5" type="checkbox" checked={parseBool(values.tts_hover_enabled)} onChange={(e) => setBool("tts_hover_enabled", e.target.checked)} /></div>
          <div className="grid gap-4 md:grid-cols-3">
            <div className="space-y-2"><Label htmlFor="tts_default_rate">Kecepatan</Label><Input id="tts_default_rate" type="number" min="0.5" max="1.5" step="0.05" value={values.tts_default_rate} onChange={(e) => setValue("tts_default_rate", e.target.value)} /></div>
            <div className="space-y-2"><Label htmlFor="tts_hover_delay_ms">Delay hover (ms)</Label><Input id="tts_hover_delay_ms" type="number" min="300" max="3000" step="100" value={values.tts_hover_delay_ms} onChange={(e) => setValue("tts_hover_delay_ms", e.target.value)} /></div>
            <div className="space-y-2"><Label htmlFor="tts_max_chars">Maks karakter</Label><Input id="tts_max_chars" type="number" min="40" max="1000" step="20" value={values.tts_max_chars} onChange={(e) => setValue("tts_max_chars", e.target.value)} /></div>
          </div>
          <div className="space-y-2"><Label htmlFor="tts_ignore_selectors">Selector yang diabaikan</Label><textarea id="tts_ignore_selectors" className="min-h-32 w-full rounded-md border bg-background px-3 py-2 font-mono text-sm" value={values.tts_ignore_selectors} onChange={(e) => setValue("tts_ignore_selectors", e.target.value)} /></div>
        </CardContent></Card>

        <Card><CardHeader><CardTitle>Catatan provider</CardTitle></CardHeader><CardContent className="space-y-3 text-sm text-muted-foreground">
          <p>Versi ini memakai Web Speech API browser. Aman untuk cPanel, tanpa API key, tanpa biaya, dan tidak mengirim teks pengunjung ke server eksternal.</p>
          <p>9Router/ElevenLabs bisa ditambahkan nanti via proxy backend, bukan langsung dari frontend agar API key tetap aman.</p>
          <div className="rounded-xl border p-4"><p className="font-medium text-foreground">Preview teks</p><p className="mt-2">Pilih teks ini di halaman publik, lalu klik “Dengarkan pilihan”.</p></div>
        </CardContent></Card>
      </div>
    </div>
  );
}
