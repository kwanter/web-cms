"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { adminRequest, adminUpdateSettings } from "@/lib/cms-admin-client";

export interface WireSetting {
  key: string;
  /** Nullable on the backend (`longText('value')->nullable()`), despite the wire contract. */
  value: string | null;
  group?: string;
  is_public?: boolean;
}

export type WireSettings = Record<string, WireSetting[]>;

export interface UseSettingsFormOptions {
  /** Keys this page manages; omit to accept every key on the wire. */
  keys?: readonly string[];
  /** Initial values merged under (and as save fallback for) loaded values. */
  defaults?: Record<string, string>;
  /** Per-key transform applied to wire values on load (e.g. pretty-print JSON). */
  transform?: (key: string, value: string) => string;
  /** Pre-save validation; return an error message to abort the save. */
  validate?: (values: Record<string, string>) => string | null;
  /** Skip the protected load until true (auth-gated pages). Defaults to true. */
  enabled?: boolean;
  successMessage: string;
  errorMessage: string;
  /** Message shown when the load fails; defaults to errorMessage. */
  loadErrorMessage?: string;
}

export interface UseSettingsFormResult {
  values: Record<string, string>;
  setValue: (key: string, value: string) => void;
  loading: boolean;
  saving: boolean;
  message: string | null;
  loadError: string | null;
  save: () => Promise<void>;
  refetch: () => void;
  /** Raw grouped wire payload for pages that render their own grouping. */
  raw: WireSettings | null;
}

export function useSettingsForm({
  keys,
  defaults,
  transform,
  validate,
  enabled = true,
  successMessage,
  errorMessage,
  loadErrorMessage,
}: UseSettingsFormOptions): UseSettingsFormResult {
  const [values, setValues] = useState<Record<string, string>>(defaults ?? {});
  const [raw, setRaw] = useState<WireSettings | null>(null);
  const [loading, setLoading] = useState(enabled);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  const defaultsRef = useRef(defaults);
  defaultsRef.current = defaults;
  const transformRef = useRef(transform);
  transformRef.current = transform;
  const keysRef = useRef(keys);
  keysRef.current = keys;

  useEffect(() => {
    if (!enabled) {
      // Auth-gated pages must not fire the protected read at all.
      setLoading(false);
      return;
    }

    let cancelled = false;

    (async () => {
      setLoading(true);
      setLoadError(null);
      try {
        const data = await adminRequest<WireSettings>("admin/settings");
        if (cancelled) return;

        const flat: Record<string, string> = {};
        for (const setting of Object.values(data).flat()) {
          if (keysRef.current && !keysRef.current.includes(setting.key)) continue;
          // The value column is nullable; a null would make controlled inputs
          // uncontrolled — normalize it away at the boundary.
          const value = typeof setting.value === "string" ? setting.value : "";
          flat[setting.key] = transformRef.current
            ? transformRef.current(setting.key, value)
            : value;
        }

        setRaw(data);
        setValues({ ...(defaultsRef.current ?? {}), ...flat });
      } catch {
        if (!cancelled) setLoadError(loadErrorMessage ?? errorMessage);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [enabled, refreshKey, errorMessage, loadErrorMessage]);

  const setValue = useCallback((key: string, value: string) => {
    setValues((prev) => ({ ...prev, [key]: value }));
  }, []);

  const save = useCallback(async () => {
    // Never write defaults over live settings: with a failed (or in-flight, or
    // auth-disabled) load there is no reliable snapshot to PUT.
    if (!enabled || loading || loadError) return;

    const payload = keys
      ? Object.fromEntries(keys.map((key) => [key, values[key] ?? defaults?.[key] ?? ""]))
      : values;

    const validationError = validate?.(payload) ?? null;
    if (validationError) {
      setMessage(validationError);
      return;
    }

    // Clear previous feedback; it must not linger while this save is pending.
    setMessage(null);
    setSaving(true);
    try {
      await adminUpdateSettings(payload);
      setMessage(successMessage);
    } catch {
      setMessage(errorMessage);
    } finally {
      setSaving(false);
    }
  }, [enabled, keys, values, defaults, validate, successMessage, errorMessage, loading, loadError]);

  const refetch = useCallback(() => setRefreshKey((n) => n + 1), []);

  return { values, setValue, loading, saving, message, loadError, save, refetch, raw };
}
