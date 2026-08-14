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


type SurveyEditorProps = {
  surveyId?: number;
};

export default function SurveyEditor({ surveyId }: SurveyEditorProps) {
  const router = useRouter();
  const isEditing = !!surveyId;

  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(isEditing);
  const [error, setError] = useState<string | null>(null);

  const [form, setForm] = useState<AdminSurveyFormData>({
    survey_type: "",
    period: "",
    score: null,
    link_detail: null,
    summary: null,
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
          link_detail: survey.link_detail,
          summary: survey.summary,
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
    </div>
  );
}
