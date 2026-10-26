"use client";

import { useRef } from "react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { useSettingsForm } from "@/hooks/use-settings-form";

const AUTOPLAY_KEY = "homepage_slider_autoplay";
const INTERVAL_KEY = "homepage_slider_interval_ms";
const MIN_INTERVAL_MS = 5000;
const MAX_INTERVAL_MS = 30000;

const SUCCESS_MESSAGE = "Pengaturan slider berhasil disimpan.";
const SAVE_ERROR_MESSAGE = "Gagal menyimpan pengaturan slider.";
const LOAD_ERROR_MESSAGE = "Gagal memuat pengaturan slider.";
const INTERVAL_TYPE_ERROR = `Interval harus berupa bilangan bulat antara ${MIN_INTERVAL_MS} dan ${MAX_INTERVAL_MS} milidetik.`;

/**
 * The wire carries canonical strings ("true"/"false"), never JSON booleans,
 * so equality against "true" is the only safe read. Boolean("false") would
 * be truthy and wrongly check the switch.
 */
const isAutoplayEnabled = (value: string | undefined): boolean =>
  value === "true";

function validateInterval(values: Record<string, string>): string | null {
  const raw = (values[INTERVAL_KEY] ?? "").trim();
  // Digits only: rejects empty input, fractions, and NaN before any Number()
  // conversion, so out-of-range and malformed values fail with an explicit
  // message instead of being silently clamped by min/max attributes.
  if (!/^\d+$/.test(raw)) return INTERVAL_TYPE_ERROR;
  const interval = Number(raw);
  if (interval < MIN_INTERVAL_MS || interval > MAX_INTERVAL_MS) {
    return INTERVAL_TYPE_ERROR;
  }
  return null;
}

export default function HomepageSliderSettings() {
  const { values, setValue, loading, saving, message, loadError, save, refetch } =
    useSettingsForm({
      keys: [AUTOPLAY_KEY, INTERVAL_KEY],
      defaults: { [AUTOPLAY_KEY]: "false", [INTERVAL_KEY]: "6000" },
      validate: validateInterval,
      successMessage: SUCCESS_MESSAGE,
      errorMessage: SAVE_ERROR_MESSAGE,
      loadErrorMessage: LOAD_ERROR_MESSAGE,
    });

  // save() re-reads state, so two clicks in the same tick would both pass its
  // in-flight checks; the ref deduplicates before the disabled prop re-renders.
  const savingRef = useRef(false);
  async function handleSave() {
    if (savingRef.current) return;
    savingRef.current = true;
    try {
      await save();
    } finally {
      savingRef.current = false;
    }
  }

  const blocked = loading || !!loadError;
  const autoplayChecked = isAutoplayEnabled(values[AUTOPLAY_KEY]);
  const saved = message === SUCCESS_MESSAGE;

  return (
    <Card>
      <CardHeader>
        <CardTitle>Pengaturan Putar Otomatis</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {loadError && (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-destructive/10 p-4 text-[var(--brand-deep)]"
          >
            <span>{loadError}</span>
            <Button
              type="button"
              variant="outline"
              className="min-h-11"
              onClick={refetch}
            >
              Coba lagi
            </Button>
          </div>
        )}

        {message && (
          <p
            role={saved ? "status" : "alert"}
            className={`text-sm ${saved ? "text-green-700" : "text-destructive"}`}
          >
            {message}
          </p>
        )}

        {loading && (
          <p role="status" className="text-sm text-muted-foreground">
            Memuat pengaturan slider...
          </p>
        )}

        <fieldset disabled={blocked || saving} className="space-y-4">
          <div>
            <Label
              htmlFor="homepage-slider-autoplay"
              className="flex min-h-11 items-center gap-3"
            >
              <Switch
                id="homepage-slider-autoplay"
                checked={autoplayChecked}
                onCheckedChange={(checked) =>
                  setValue(AUTOPLAY_KEY, checked ? "true" : "false")
                }
              />
              <span>Putar Otomatis</span>
            </Label>
            <p className="mt-1 text-xs text-muted-foreground">
              Slide berganti sendiri ketika pengunjung tidak sedang
              berinteraksi.
            </p>
          </div>

          <div className="space-y-2">
            <Label htmlFor="homepage-slider-interval">
              Interval antar slide (milidetik)
            </Label>
            <div className="flex items-center gap-2">
              <Input
                id="homepage-slider-interval"
                type="number"
                inputMode="numeric"
                min={MIN_INTERVAL_MS}
                max={MAX_INTERVAL_MS}
                step={1}
                value={values[INTERVAL_KEY] ?? ""}
                onChange={(event) =>
                  setValue(INTERVAL_KEY, event.target.value)
                }
                className="min-h-11 w-32"
              />
              <span className="whitespace-nowrap text-sm text-muted-foreground">
                ms
              </span>
            </div>
            <p className="text-xs text-muted-foreground">
              Jeda antar slide, antara {MIN_INTERVAL_MS} dan {MAX_INTERVAL_MS}{" "}
              milidetik.
            </p>
          </div>

          <Button
            type="button"
            className="min-h-11"
            disabled={blocked || saving}
            onClick={handleSave}
          >
            {saving ? "Menyimpan..." : "Simpan pengaturan slider"}
          </Button>
        </fieldset>
      </CardContent>
    </Card>
  );
}
