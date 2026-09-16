"use client";

import { useRouter } from "next/navigation";
import { useState, useEffect } from "react";

import { useFormDirty } from "@/components/cms/editor-dirty";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  adminCreate,
  adminShow,
  adminUpdate,
} from "@/lib/cms-admin-client";

import type {
  AdminSurvey,
  AdminSurveyFormData,
  AdminResourceResponse,
} from "@/lib/cms-admin-types";

// Keys MUST be the survey's edu_* form/API fields — the grid writes straight
// into the form, and unprefixed keys here once sent data the backend silently
// dropped (every edu_* saved as null).
const EDUCATION_FIELDS = [
  ["edu_tidak_sekolah", "Tidak Sekolah"],
  ["edu_sd", "SD"],
  ["edu_smp", "SMP"],
  ["edu_sma_smk", "SMA/SMK"],
  ["edu_d1", "D1"],
  ["edu_d2", "D2"],
  ["edu_d3", "D3"],
  ["edu_d4", "D4"],
  ["edu_s1", "S1"],
  ["edu_s2", "S2"],
  ["edu_s3", "S3"],
] as const;

type SurveyFormState = AdminSurveyFormData & {
  edu_tidak_sekolah: number | null;
  edu_sd: number | null;
  edu_smp: number | null;
  edu_sma_smk: number | null;
  edu_d1: number | null;
  edu_d2: number | null;
  edu_d3: number | null;
  edu_d4: number | null;
  edu_s1: number | null;
  edu_s2: number | null;
  edu_s3: number | null;
};


type SurveyEditorProps = {
  surveyId?: number;
};

export default function SurveyEditor({ surveyId }: SurveyEditorProps) {
  const router = useRouter();
  const isEditing = !!surveyId;

  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(isEditing);
  const [error, setError] = useState<string | null>(null);

  const [form, setForm] = useState<SurveyFormState>({
    survey_type: "",
    period: "",
    score: null,
    link_detail: null,
    summary: null,
    respondents_total: null,
    respondents_male: null,
    respondents_female: null,
    edu_tidak_sekolah: null,
    edu_sd: null,
    edu_smp: null,
    edu_sma_smk: null,
    edu_d1: null,
    edu_d2: null,
    edu_d3: null,
    edu_d4: null,
    edu_s1: null,
    edu_s2: null,
    edu_s3: null,
  });

  useFormDirty(form, isEditing ? !loading : true);

  // Load existing survey for editing
  useEffect(() => {
    if (!surveyId) return;
    setLoading(true);
    adminShow<AdminResourceResponse<AdminSurvey>>("admin/surveys", surveyId)
      .then((res) => {
        const survey = res.data;
        setForm({
          survey_type: survey.survey_type,
          period: survey.period,
          score: survey.score,
          max_score: survey.max_score,
          link_detail: survey.link_detail,
          summary: survey.summary,
          respondents_total: survey.respondents_total,
          respondents_male: survey.respondents_male,
          respondents_female: survey.respondents_female,
          edu_tidak_sekolah: survey.edu_tidak_sekolah,
          edu_sd: survey.edu_sd,
          edu_smp: survey.edu_smp,
          edu_sma_smk: survey.edu_sma_smk,
          edu_d1: survey.edu_d1,
          edu_d2: survey.edu_d2,
          edu_d3: survey.edu_d3,
          edu_d4: survey.edu_d4,
          edu_s1: survey.edu_s1,
          edu_s2: survey.edu_s2,
          edu_s3: survey.edu_s3,
        });
      })
      .catch(() => setError("Gagal memuat survei"))
      .finally(() => setLoading(false));
  }, [surveyId]);

  const handleSave = async () => {
    setSaving(true);
    setError(null);
    try {
      if (isEditing) {
        await adminUpdate("admin/surveys", surveyId!, form);
      } else {
        await adminCreate("admin/surveys", form);
      }
      router.push("/cms/dashboard/surveys");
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
            {isEditing ? "Edit Survei" : "Tambah Survei Baru"}
          </h1>
          {isEditing && (
            <p className="text-sm text-muted-foreground">
              Mengedit survei yang sudah ada
            </p>
          )}
        </div>
        <div className="flex gap-2">
          <Button
            variant="outline"
            onClick={() => router.push("/cms/dashboard/surveys")}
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
          <div className="grid gap-4 md:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="survey_type">Tipe Survei</Label>
              <Input
                id="survey_type"
                value={form.survey_type}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, survey_type: e.target.value }))
                }
                placeholder="Contoh: IKM"
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="period">Periode</Label>
              <Input
                id="period"
                value={form.period}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, period: e.target.value }))
                }
                placeholder="Contoh: 2024-T1"
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="score">Skor</Label>
              <Input
                id="score"
                value={form.score ?? ""}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    score: e.target.value ? Number(e.target.value) : null,
                  }))
                }
                placeholder="Contoh: 85.5"
                type="number"
                step="0.1"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="max_score">Skor Maksimal</Label>
              <Input
                id="max_score"
                value={form.max_score ?? ""}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    max_score: e.target.value ? Number(e.target.value) : null,
                  }))
                }
                placeholder="Kosongkan untuk 100"
                type="number"
                step="0.1"
                min={0.1}
              />
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="link_detail">Link Detail</Label>
            <Input
              id="link_detail"
              value={form.link_detail ?? ""}
              onChange={(e) =>
                setForm((prev) => ({
                  ...prev,
                  link_detail: e.target.value || null,
                }))
              }
              placeholder="https://..."
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="summary">Ringkasan</Label>
            <Textarea
              id="summary"
              value={form.summary ?? ""}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, summary: e.target.value || null }))
              }
              rows={4}
              placeholder="Ringkasan hasil survei"
            />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Responden Survei</CardTitle>
          <p className="text-sm text-muted-foreground">
            Opsional — jumlah peserta dan demografi dari laporan survei.
            Ditampilkan di halaman depan.
          </p>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-3">
            {(
              [
                ["respondents_total", "Total Responden"],
                ["respondents_male", "Laki-laki"],
                ["respondents_female", "Perempuan"],
              ] as const
            ).map(([field, label]) => (
              <div key={field} className="space-y-2">
                <Label htmlFor={field}>{label}</Label>
                <Input
                  id={field}
                  type="number"
                  min={0}
                  value={form[field] ?? ""}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      [field]: e.target.value === "" ? null : Math.max(0, Number(e.target.value)),
                    }))
                  }
                />
              </div>
            ))}
          </div>

          <div>
            <Label>Pendidikan Terakhir</Label>
            <div className="mt-2 grid gap-3 sm:grid-cols-4">
              {EDUCATION_FIELDS.map(([key, label]) => (
                <div key={key} className="space-y-1">
                  <Label htmlFor={key} className="text-xs">
                    {label}
                  </Label>
                  <Input
                    id={key}
                    type="number"
                    min={0}
                    value={form[key] ?? ""}
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        [key]: e.target.value === "" ? null : Math.max(0, Number(e.target.value)),
                      }))
                    }
                  />
                </div>
              ))}
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
