"use client";

import { useRouter } from "next/navigation";
import { useState, useEffect } from "react";

import { useFormDirty } from "@/components/cms/editor-dirty";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  adminCreate,
  adminShow,
  adminUpdate,
} from "@/lib/cms-admin-client";

import type {
  AdminCaseStatistic,
  AdminCaseStatisticFormData,
  AdminResourceResponse,
} from "@/lib/cms-admin-types";


type StatisticEditorProps = {
  statisticId?: number;
};

export default function StatisticEditor({ statisticId }: StatisticEditorProps) {
  const router = useRouter();
  const isEditing = !!statisticId;

  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(isEditing);
  const [error, setError] = useState<string | null>(null);

  const [form, setForm] = useState<AdminCaseStatisticFormData>({
    period: "",
    case_type: "",
    classification: "",
    sisa_bulan_lalu: 0,
    perkara_masuk: 0,
    putus: 0,
    minutasi: 0,
    belum_minutasi: 0,
    sisa: 0,
  });

  useFormDirty(form, isEditing ? !loading : true);

  // Load existing statistic for editing
  useEffect(() => {
    if (!statisticId) return;
    setLoading(true);
    adminShow<AdminResourceResponse<AdminCaseStatistic>>("admin/case-statistics", statisticId)
      .then((res) => {
        const stat = res.data;
        setForm({
          period: stat.period,
          case_type: stat.case_type,
          classification: stat.classification,
          sisa_bulan_lalu: stat.sisa_bulan_lalu ?? 0,
          perkara_masuk: stat.perkara_masuk ?? 0,
          putus: stat.putus ?? 0,
          minutasi: stat.minutasi ?? 0,
          belum_minutasi: stat.belum_minutasi ?? 0,
          sisa: stat.sisa ?? 0,
        });
      })
      .catch(() => setError("Gagal memuat statistik"))
      .finally(() => setLoading(false));
  }, [statisticId]);

  const handleSave = async () => {
    setSaving(true);
    setError(null);
    try {
      if (isEditing) {
        await adminUpdate("admin/case-statistics", statisticId!, form);
      } else {
        await adminCreate("admin/case-statistics", form);
      }
      router.push("/cms/dashboard/statistics");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal menyimpan");
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="h-8 w-full bg-muted animate-pulse rounded" />
        <div className="h-64 w-full bg-muted animate-pulse rounded" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">
            {isEditing ? "Edit Statistik" : "Tambah Statistik Baru"}
          </h1>
          {isEditing && (
            <p className="text-sm text-muted-foreground">
              Mengedit statistik yang sudah ada
            </p>
          )}
        </div>
        <div className="flex gap-2">
          <Button
            variant="outline"
            onClick={() => router.push("/cms/dashboard/statistics")}
          >
            Batal
          </Button>
          <Button onClick={handleSave} disabled={saving}>
            {saving ? "Menyimpan..." : "Simpan"}
          </Button>
        </div>
      </div>

      {error && (
        <Card className="border-destructive">
          <CardContent className="pt-6">
            <p className="text-destructive text-sm">{error}</p>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardContent className="space-y-4 pt-6">
          <div className="grid gap-4 md:grid-cols-3">
            <div className="space-y-2">
              <Label htmlFor="period">Periode</Label>
              <Input
                id="period"
                value={form.period}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, period: e.target.value }))
                }
                placeholder="Contoh: 2026-04"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="case_type">Tipe Perkara</Label>
              <select
                id="case_type"
                value={form.case_type}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, case_type: e.target.value }))
                }
                className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm"
              >
                <option value="">Pilih tipe</option>
                <option value="perdata">Perdata</option>
                <option value="pidana">Pidana</option>
              </select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="classification">Klasifikasi</Label>
              <Input
                id="classification"
                value={form.classification}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, classification: e.target.value }))
                }
                placeholder="Contoh: Gugatan"
              />
            </div>
          </div>

          <div className="grid gap-4 md:grid-cols-3">
            <div className="space-y-2">
              <Label htmlFor="sisa_bulan_lalu">Sisa Bulan Lalu</Label>
              <Input id="sisa_bulan_lalu" type="number" value={form.sisa_bulan_lalu}
                onChange={(e) => setForm((p) => ({ ...p, sisa_bulan_lalu: parseInt(e.target.value, 10) || 0 }))} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="perkara_masuk">Perkara Masuk</Label>
              <Input id="perkara_masuk" type="number" value={form.perkara_masuk}
                onChange={(e) => setForm((p) => ({ ...p, perkara_masuk: parseInt(e.target.value, 10) || 0 }))} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="putus">Putus</Label>
              <Input id="putus" type="number" value={form.putus}
                onChange={(e) => setForm((p) => ({ ...p, putus: parseInt(e.target.value, 10) || 0 }))} />
            </div>
          </div>

          <div className="grid gap-4 md:grid-cols-3">
            <div className="space-y-2">
              <Label htmlFor="minutasi">Minutasi</Label>
              <Input id="minutasi" type="number" value={form.minutasi}
                onChange={(e) => setForm((p) => ({ ...p, minutasi: parseInt(e.target.value, 10) || 0 }))} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="belum_minutasi">Belum Minutasi</Label>
              <Input id="belum_minutasi" type="number" value={form.belum_minutasi}
                onChange={(e) => setForm((p) => ({ ...p, belum_minutasi: parseInt(e.target.value, 10) || 0 }))} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="sisa">Sisa</Label>
              <Input id="sisa" type="number" value={form.sisa}
                onChange={(e) => setForm((p) => ({ ...p, sisa: parseInt(e.target.value, 10) || 0 }))} />
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
