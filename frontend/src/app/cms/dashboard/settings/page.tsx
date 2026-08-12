"use client";

import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useAdminResource } from "@/hooks/use-admin-resource";
import { adminRequest, adminUpdateSettings } from "@/lib/cms-admin-client";

import type { AdminSettingGroup } from "@/lib/cms-admin-types";

const FRIENDLY_LABELS: Record<string, string> = {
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
  const [saving, setSaving] = useState(false);
  const [values, setValues] = useState<Record<string, string>>({});
  const [message, setMessage] = useState<string | null>(null);

  const { data: raw, loading } = useAdminResource<Record<string, Array<{ group: string; key: string; value: string; is_public: boolean }>>>(
    () => adminRequest<Record<string, Array<{ group: string; key: string; value: string; is_public: boolean }>>>("admin/settings"),
    [],
  );

  const [groups, setGroups] = useState<AdminSettingGroup[]>([]);

  // Sync loaded settings into grouped form state.
  useEffect(() => {
    if (!raw) return;
    // Settings API returns grouped object, not paginated array
    const grouped: AdminSettingGroup[] = Object.entries(raw).map(([group, settings]) => ({
      group,
      label: GROUP_LABELS[group] ?? group.charAt(0).toUpperCase() + group.slice(1).replace(/_/g, " "),
      settings,
    }));
    setGroups(grouped);
    const initial: Record<string, string> = {};
    grouped.forEach((g) => {
      g.settings.forEach((s) => {
        initial[s.key] = s.value;
      });
    });
    setValues(initial);
  }, [raw]);

  const handleSave = async () => {
    setSaving(true);
    setMessage(null);
    try {
      await adminUpdateSettings(values);
      setMessage("Pengaturan berhasil disimpan.");
    } catch {
      setMessage("Gagal menyimpan pengaturan.");
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <div className="h-64 w-full bg-muted animate-pulse rounded" />;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Pengaturan</h1>
          <p className="text-sm text-muted-foreground">Kelola pengaturan situs.</p>
        </div>
        <Button onClick={handleSave} disabled={saving}>
          {saving ? "Menyimpan..." : "Simpan Semua"}
        </Button>
      </div>

      {message && (
        <Card className={message.includes("berhasil") ? "border-green-500" : "border-destructive"}>
          <CardContent className="pt-6">
            <p className={`text-sm ${message.includes("berhasil") ? "text-green-700" : "text-destructive"}`}>
              {message}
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
                          onChange={(e) => setValues((prev) => ({ ...prev, [s.key]: e.target.value }))}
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
