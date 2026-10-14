"use client";

import { useMemo } from "react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useSettingsForm } from "@/hooks/use-settings-form";

import type { AdminSettingGroup } from "@/lib/cms-admin-types";

const FRIENDLY_LABELS: Record<string, string> = {
  hero_title: "Judul Hero",
  hero_image: "Gambar Hero",
  youtube_api_key: "YouTube API Key",
  sipp_api_url: "SIPP API URL",
  sipp_api_key: "SIPP API Key",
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
  });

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
        <Button onClick={save} disabled={saving || !!loadError}>
          {saving ? "Menyimpan..." : "Simpan Semua"}
        </Button>
      </div>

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
                <CardContent className="space-y-4">
                  {g.settings.map((s, i) => (
                    <div key={s.key}>
                      <div className="space-y-2">
                        <Label htmlFor={s.key}>{FRIENDLY_LABELS[s.key] ?? s.key.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase())}</Label>
                        <Input
                          id={s.key}
                          value={values[s.key] ?? ""}
                          onChange={(e) => setValue(s.key, e.target.value)}
                        />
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
    </div>
  );
}
