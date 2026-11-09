"use client";

import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAdminResource } from "@/hooks/use-admin-resource";
import { useAsyncAction } from "@/hooks/use-async-action";
import { adminRequest, adminUpdateSettings } from "@/lib/cms-admin-client";
import { safeRemoteUrl } from "@/lib/cms-mappers/shared";

import type { WireSettings } from "@/hooks/use-settings-form";

type Source = { label: string; url: string };

function SourceForm({ initial }: { initial: Source[] }) {
  const [sources, setSources] = useState(initial);
  // One write lifecycle: pending disables the form, succeeded shows the
  // confirmation, failed carries the message. start() also refuses a second
  // submit while one is in flight.
  const {
    state: submit,
    start: startSubmit,
    succeed: succeedSubmit,
    fail: failSubmit,
    reset: resetSubmit,
  } = useAsyncAction();
  const saving = submit.status === "pending";
  const saved = submit.status === "succeeded";
  const error = submit.status === "failed" ? submit.message : "";

  // Editing after a successful save hides the confirmation, as before. A
  // failed message stays until the next submit.
  const clearSaved = () => {
    if (submit.status === "succeeded") resetSubmit();
  };

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const entries = sources.map(({ label, url }) => [label.trim(), url.trim()]);
    if (entries.some(([label]) => !label) || new Set(entries.map(([label]) => label)).size !== entries.length) {
      failSubmit("Nama setiap sumber harus diisi dan unik.");
      return;
    }
    if (entries.some(([, url]) => !safeRemoteUrl(url))) {
      failSubmit("URL sumber harus berupa alamat HTTP atau HTTPS yang valid.");
      return;
    }
    if (!startSubmit()) return;
    try {
      await adminUpdateSettings({ rss_sources: JSON.stringify(Object.fromEntries(entries)) });
      succeedSubmit();
    } catch {
      failSubmit("Gagal menyimpan sumber. Perubahan Anda tetap tersedia untuk dicoba kembali.");
    }
  }

  return (
    <form onSubmit={save} noValidate className="space-y-4">
      <p className="text-sm text-muted-foreground">Urutan sumber mengikuti panel beranda, dua sumber per baris. Nama PT dan URL dapat diubah. Setelah mengubah URL, jalankan sinkronisasi.</p>
      {sources.map((source, index) => (
        <fieldset key={index} disabled={saving} className="grid gap-3 rounded-md border p-4 md:grid-cols-2">
          <legend className="px-1 text-sm font-medium">Sumber {index + 1}</legend>
          <div className="space-y-2">
            <Label htmlFor={`rss-label-${index}`}>Nama sumber {index + 1}</Label>
            <Input id={`rss-label-${index}`} value={source.label} maxLength={255} onChange={(event) => {
              clearSaved();
              setSources(sources.map((item, at) => at === index ? { ...item, label: event.target.value } : item));
            }} />
          </div>
          <div className="space-y-2">
            <Label htmlFor={`rss-url-${index}`}>URL sumber {index + 1}</Label>
            <Input id={`rss-url-${index}`} type="url" value={source.url} onChange={(event) => {
              clearSaved();
              setSources(sources.map((item, at) => at === index ? { ...item, url: event.target.value } : item));
            }} />
          </div>
        </fieldset>
      ))}
      {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}
      {saved ? <p role="status" className="text-sm">Sumber berhasil disimpan.</p> : null}
      <Button type="submit" disabled={saving}>{saving ? "Menyimpan..." : "Simpan sumber"}</Button>
    </form>
  );
}

export function RssSourceSettings() {
  const { data, loading, error } = useAdminResource<WireSettings>(() => adminRequest("admin/settings"));
  if (loading) return <p role="status">Memuat pengaturan sumber...</p>;
  if (error || !data) return <p role="alert">Gagal memuat pengaturan sumber. Muat ulang halaman sebelum menyimpan.</p>;

  const setting = Object.values(data).flat().find((item) => item.key === "rss_sources");
  let sources: Source[];
  try {
    const parsed: unknown = JSON.parse(setting?.value ?? "null");
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("Invalid source map");
    sources = Object.entries(parsed).map(([label, url]) => {
      if (typeof url !== "string") throw new Error("Invalid source URL");
      return { label, url };
    });
  } catch {
    return <p role="alert">Pengaturan sumber belum tersedia atau tidak valid. Periksa migrasi pengaturan RSS.</p>;
  }
  if (sources.length === 0) return <p>Belum ada sumber yang dikonfigurasi.</p>;

  return (
    <Card>
      <CardHeader><CardTitle>Pengaturan Sumber Kabar Peradilan</CardTitle></CardHeader>
      <CardContent><SourceForm initial={sources} /></CardContent>
    </Card>
  );
}
