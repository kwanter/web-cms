"use client";

import { useMemo, useRef, useState } from "react";

import { MediaLibraryBrowser } from "@/components/cms/media-library-browser";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useSettingsForm } from "@/hooks/use-settings-form";
import { resolveAdminAssetUrl, uploadMediaFile } from "@/lib/cms-admin-client";
import { safeRemoteUrl } from "@/lib/cms-mappers/shared";

import type { AdminSettingGroup } from "@/lib/cms-admin-types";

/** Settings whose value is an image path from the Berkas media library. */
const IMAGE_SETTING_KEYS = new Set([
  "hero_image",
  "maklumat_publik_image",
  "maklumat_informasi_image",
  "ketua_greeting_image",
  "wbk_logo",
  "wbbm_logo",
]);

/** Settings rendered as an on/off switch (stored as the strings true/false). */
const BOOLEAN_SETTING_KEYS = new Set([
  "sipp_schedule_sync_enabled",
  "sipp_statistics_sync_enabled",
]);

const isTruthySetting = (value: string | undefined): boolean =>
  value === "true" || value === "1";

const RSS_FEEDS = [
  { label: "Pengumuman Mahkamah Agung", pattern: /^pengumuman (?:mahkamah agung(?: ri)?|ma)$/i },
  { label: "Pengumuman Badilum", pattern: /^pengumuman badilum$/i },
  { label: "Berita Mahkamah Agung", pattern: /^berita (?:mahkamah agung(?: ri)?|ma)$/i },
  { label: "Berita Badilum", pattern: /^berita badilum$/i },
  { label: "Pengumuman PT", pattern: /^pengumuman pt(?:\s+.+)?$/i },
  { label: "Berita PT", pattern: /^berita pt(?:\s+.+)?$/i },
] as const;

function parseRssSources(value: string | undefined): Record<string, string> | null {
  if (value === undefined) return null;
  try {
    const parsed: unknown = JSON.parse(value);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
    if (Object.values(parsed).some((entry) => typeof entry !== "string")) return null;
    return parsed as Record<string, string>;
  } catch {
    return null;
  }
}

function rssMatches(sources: Record<string, string> | null): string[][] {
  return RSS_FEEDS.map(({ pattern }) =>
    Object.keys(sources ?? {}).filter((key) => pattern.test(key.trim())),
  );
}

function prepareSettingsPayload(values: Record<string, string>): Record<string, string> {
  if (values.rss_sources === undefined) return values;
  const sources = parseRssSources(values.rss_sources);
  const matches = rssMatches(sources);
  if (!sources || matches.some((keys) => keys.length !== 1)) {
    const { rss_sources: _rssSources, ...remaining } = values;
    return remaining;
  }
  const trimmed = { ...sources };
  for (const [key] of matches) trimmed[key] = trimmed[key].trim();
  return { ...values, rss_sources: JSON.stringify(trimmed) };
}

const FRIENDLY_LABELS: Record<string, string> = {
  court_work_hours_mon_thu: "Jam Kerja Pengadilan Senin-Kamis",
  court_break_hours_mon_thu: "Jam Istirahat Pengadilan Senin-Kamis",
  court_work_hours_fri: "Jam Kerja Pengadilan Jumat",
  court_break_hours_fri: "Jam Istirahat Pengadilan Jumat",
  hero_title: "Judul Hero",
  hero_image: "Gambar Hero",
  wbk_logo: "Logo WBK",
  wbbm_logo: "Logo WBBM",
  rss_sources: "Sumber RSS",
  tagline: "Site Tagline",
  youtube_api_key: "YouTube API Key",
  sipp_api_url: "SIPP API URL",
  sipp_api_key: "SIPP API Key",
  sipp_schedule_sync_enabled: "Sinkronisasi Jadwal SIPP dari Server Ini",
  sipp_statistics_sync_enabled: "Sinkronisasi Statistik Perkara dari Server Ini",
  service_hours_mon_thu: "Jam Layanan Senin — Kamis",
  break_hours_mon_thu:   "Jam Istirahat Senin — Kamis",
  service_hours_fri:     "Jam Layanan Jumat",
  break_hours_fri:       "Jam Istirahat Jumat",
};

const GROUP_LABELS: Record<string, string> = {
  general:  "Umum",
  contact:  "Kontak",
  seo:      "SEO",
  social:   "Sosial Media",
};

export default function SettingsPage() {
  const { values, setValue, loading, saving, message, loadError, save, raw } = useSettingsForm({
    successMessage: "Pengaturan berhasil disimpan.",
    errorMessage: "Gagal menyimpan pengaturan.",
    loadErrorMessage: "Gagal memuat pengaturan.",
    preparePayload: prepareSettingsPayload,
  });

  const [pickerKey, setPickerKey] = useState<string | null>(null);
  const [logoUploads, setLogoUploads] = useState<Record<string, boolean>>({});
  const [logoErrors, setLogoErrors] = useState<Record<string, string>>({});
  const logoSequences = useRef<Record<string, number>>({});

  function cancelLogoUpload(key: string) {
    logoSequences.current[key] = (logoSequences.current[key] ?? 0) + 1;
    setLogoUploads((current) => ({ ...current, [key]: false }));
    setLogoErrors((current) => ({ ...current, [key]: "" }));
  }

  async function uploadLogo(key: string, file: File) {
    const allowedTypes = ["image/jpeg", "image/png", "image/webp"];
    if (!allowedTypes.includes(file.type)) {
      cancelLogoUpload(key);
      setLogoErrors((current) => ({ ...current, [key]: "Pilih gambar JPEG, PNG atau WebP." }));
      return;
    }
    const sequence = (logoSequences.current[key] ?? 0) + 1;
    logoSequences.current[key] = sequence;
    setLogoUploads((current) => ({ ...current, [key]: true }));
    setLogoErrors((current) => ({ ...current, [key]: "" }));
    try {
      const uploaded = await uploadMediaFile(file);
      if (logoSequences.current[key] === sequence) {
        if (!allowedTypes.includes(uploaded.mime_type)) {
          setLogoErrors((current) => ({ ...current, [key]: "Pilih gambar JPEG, PNG atau WebP." }));
        } else {
          setValue(key, uploaded.url);
        }
      }
    } catch {
      if (logoSequences.current[key] === sequence) {
        setLogoErrors((current) => ({ ...current, [key]: "Gagal mengunggah gambar. Coba lagi." }));
      }
    } finally {
      if (logoSequences.current[key] === sequence) {
        setLogoUploads((current) => ({ ...current, [key]: false }));
      }
    }
  }
  const rssSources = useMemo(() => parseRssSources(values.rss_sources), [values.rss_sources]);
  const matches = rssMatches(rssSources);
  const rssKeys = matches.map((keys) => keys.length === 1 ? keys[0] : null);
  const rssUnrecognized = values.rss_sources !== undefined && (!rssSources || rssKeys.some((key) => !key));
  const rssInvalid = !rssUnrecognized && rssSources !== null
    && rssKeys.some((key) => key !== null && !safeRemoteUrl(rssSources[key]?.trim() ?? ""));

  // Fresh action feedback wins; otherwise a failed load is surfaced here too.
  const displayMessage = message ?? loadError;

  // Settings API returns a grouped object, not a paginated array.
  const groups = useMemo<AdminSettingGroup[]>(
    () =>
      Object.entries(raw ?? {}).map(([group, settings]) => ({
        group,
        label:
          GROUP_LABELS[group] ??
          group.charAt(0).toUpperCase() + group.slice(1).replace(/_/g, " "),
        settings: settings.map((setting) => ({
          group: setting.group ?? group,
          key: setting.key,
          // The wire value is nullable; the admin type mirrors the form's string.
          value: setting.value ?? "",
          is_public: setting.is_public ?? false,
        })),
      })),
    [raw],
  );

  if (loading) return <div className="h-64 w-full bg-muted animate-pulse rounded" />;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Pengaturan</h1>
          <p className="text-sm text-muted-foreground">Kelola pengaturan situs.</p>
        </div>
        <Button onClick={save} disabled={saving || !!loadError || rssInvalid || Object.values(logoUploads).some(Boolean)}>
          {saving ? "Menyimpan..." : "Simpan Semua"}
        </Button>
      </div>

      {rssUnrecognized && <p role="status" className="text-sm text-muted-foreground">Pengaturan lain dapat disimpan; sumber RSS yang tidak dikenali tidak akan diubah.</p>}
      {rssInvalid && <p role="status" className="text-sm text-destructive">Perbaiki URL RSS pada tab Integrations sebelum menyimpan.</p>}

      {displayMessage && (
        <Card className={displayMessage.includes("berhasil") ? "border-green-500" : "border-destructive"}>
          <CardContent className="pt-6">
            <p className={`text-sm ${displayMessage.includes("berhasil") ? "text-green-700" : "text-destructive"}`}>
              {displayMessage}
            </p>
          </CardContent>
        </Card>
      )}

      {groups.length === 0 ? (
        <Card>
          <CardContent className="pt-6 text-center text-muted-foreground">
            Tidak ada pengaturan ditemukan.
          </CardContent>
        </Card>
      ) : (
        <Tabs defaultValue={groups[0]?.group}>
          <TabsList>
            {groups.map((g) => (
              <TabsTrigger key={g.group} value={g.group}>
                {g.label}
              </TabsTrigger>
            ))}
          </TabsList>

          {groups.map((g) => (
            <TabsContent key={g.group} value={g.group}>
              <Card>
                <CardHeader>
                  <CardTitle>{g.label}</CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">                  {g.settings.map((s, i) => (
                    <div key={s.key}>
                      <div className="space-y-2">
                        <Label htmlFor={s.key}>{FRIENDLY_LABELS[s.key] ?? s.key.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase())}</Label>
                        {s.key === "rss_sources" ? (
                          rssUnrecognized ? (
                            <p role="alert" className="text-sm text-destructive">
                              Sumber RSS tidak dapat dikenali dengan aman. {rssSources
                                ? matches.map((keys, index) => keys.length === 1 ? null : `${RSS_FEEDS[index].label}: ${keys.length ? keys.join(", ") : "tidak ditemukan"}`).filter(Boolean).join("; ")
                                : "Data sumber tidak valid."} Periksa nama sumber pada menu RSS Feed.
                            </p>
                          ) : rssSources ? (
                            <div className="space-y-4">
                              {RSS_FEEDS.map(({ label }, index) => {
                                const key = rssKeys[index];
                                if (!key) return null;
                                return (
                                  <div key={key} className="space-y-2">
                                    <Label htmlFor={`rss-feed-${index}`}>{label}</Label>
                                    <Input
                                      id={`rss-feed-${index}`}
                                      type="url"
                                      value={rssSources[key]}
                                      aria-invalid={!safeRemoteUrl(rssSources[key].trim())}
                                      aria-describedby={!safeRemoteUrl(rssSources[key].trim()) ? `rss-error-${index}` : undefined}
                                      onChange={(event) => setValue("rss_sources", JSON.stringify({ ...rssSources, [key]: event.target.value }))}
                                    />
                                    {!safeRemoteUrl(rssSources[key].trim()) && <p id={`rss-error-${index}`} className="text-sm text-destructive">Masukkan URL HTTP atau HTTPS yang valid.</p>}
                                  </div>
                                );
                              })}
                              {rssInvalid && <p role="alert" className="text-sm text-destructive">Setiap URL RSS harus berupa alamat HTTP atau HTTPS yang valid.</p>}
                              <p className="text-sm text-muted-foreground">Sumber tambahan tetap disimpan. Jalankan sinkronisasi RSS setelah mengubah URL.</p>
                            </div>
                          ) : null
                        ) : BOOLEAN_SETTING_KEYS.has(s.key) ? (
                          <div className="flex items-center gap-3">
                            <Switch
                              id={s.key}
                              checked={isTruthySetting(values[s.key])}
                              onCheckedChange={(checked) => setValue(s.key, checked ? "true" : "false")}
                            />
                            <span className="text-xs text-muted-foreground">
                              Matikan bila sinkronisasi dijalankan dari server push (jaringan kantor).
                            </span>
                          </div>
                        ) : IMAGE_SETTING_KEYS.has(s.key) ? (
                          <div className="flex flex-wrap items-start gap-2">
                            <Input
                              id={s.key}
                              value={values[s.key] ?? ""}
                              onChange={(e) => {
                                if (s.key === "wbk_logo" || s.key === "wbbm_logo") cancelLogoUpload(s.key);
                                setValue(s.key, e.target.value);
                              }}
                              className="min-w-0 flex-1"
                            />
                            <Button
                              type="button"
                              variant="outline"
                              onClick={() => setPickerKey(s.key)}
                            >
                              Pilih dari Berkas
                            </Button>
                            {(s.key === "wbk_logo" || s.key === "wbbm_logo") && (
                              <div className="space-y-2">
                                <Label htmlFor={`upload-${s.key}`}>Unggah {FRIENDLY_LABELS[s.key]}</Label>
                                <Input
                                  id={`upload-${s.key}`}
                                  type="file"
                                  accept="image/jpeg,image/png,image/webp"
                                  onChange={(event) => {
                                    const file = event.target.files?.[0];
                                    event.target.value = "";
                                    if (file) void uploadLogo(s.key, file);
                                  }}
                                />
                                {logoUploads[s.key] && <p role="status" className="text-sm text-muted-foreground">Mengunggah gambar...</p>}
                                {logoErrors[s.key] && <p role="alert" className="text-sm text-destructive">{logoErrors[s.key]}</p>}
                              </div>
                            )}
                            {resolveAdminAssetUrl(values[s.key] ?? "") ? (
                              <img
                                src={resolveAdminAssetUrl(values[s.key] ?? "") ?? undefined}
                                alt={`Pratinjau ${FRIENDLY_LABELS[s.key] ?? s.key}`}
                                className="h-20 w-32 rounded border object-cover"
                              />
                            ) : null}
                          </div>
                        ) : (
                          <Input
                            id={s.key}
                            value={values[s.key] ?? ""}
                            onChange={(e) => setValue(s.key, e.target.value)}
                          />
                        )}
                      </div>
                      {i < g.settings.length - 1 && <Separator className="mt-4" />}
                    </div>
                  ))}
                </CardContent>
              </Card>
            </TabsContent>
          ))}
        </Tabs>
      )}

      {pickerKey !== null && (
        <MediaLibraryBrowser
          open
          filterType="image"
          title="Pilih Gambar dari Berkas"
          onOpenChange={(open) => {
            if (!open) setPickerKey(null);
          }}
          onSelect={(file) => {
            if (pickerKey === "wbk_logo" || pickerKey === "wbbm_logo") cancelLogoUpload(pickerKey);
            setValue(pickerKey, file.url);
            setPickerKey(null);
          }}
        />
      )}
    </div>
  );
}
