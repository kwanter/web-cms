"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { useAsyncAction } from "@/hooks/use-async-action";
import { adminRequest, adminUpdateSettings } from "@/lib/cms-admin-client";

import type { AsyncActionState } from "@/lib/async-action";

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
  /** Select or transform values before saving, without changing form state. */
  preparePayload?: (values: Record<string, string>) => Record<string, string>;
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
  /** Explicit outcome of the last save, so callers stop comparing message copy. */
  status: AsyncActionState["status"];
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
  preparePayload,
  enabled = true,
  successMessage,
  errorMessage,
  loadErrorMessage,
}: UseSettingsFormOptions): UseSettingsFormResult {
  const [values, setValues] = useState<Record<string, string>>(defaults ?? {});
  const [raw, setRaw] = useState<WireSettings | null>(null);
  const { state: actionState, start: startSave, succeed: succeedSave, fail: failSave } = useAsyncAction();
  const [requestError, setLoadError] = useState<string | null>(null);
  const [request, setRequest] = useState({ enabled, errorMessage, loadErrorMessage, key: 0 });
  const [settledKey, setSettledKey] = useState(-1);
  let currentRequest = request;
  if (request.enabled !== enabled || request.errorMessage !== errorMessage || request.loadErrorMessage !== loadErrorMessage) {
    currentRequest = { enabled, errorMessage, loadErrorMessage, key: request.key + 1 };
    setRequest(currentRequest);
  }
  const refreshKey = currentRequest.key;
  const loading = enabled && settledKey !== refreshKey;
  const loadError = loading ? null : requestError;

  const defaultsRef = useRef(defaults);
  const transformRef = useRef(transform);
  const keysRef = useRef(keys);
  useEffect(() => {
    defaultsRef.current = defaults;
    transformRef.current = transform;
    keysRef.current = keys;
  });

  useEffect(() => {
    if (!enabled) {
      // Auth-gated pages must not fire the protected read at all.
      return;
    }

    let cancelled = false;

    (async () => {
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
        setLoadError(null);
      } catch {
        if (!cancelled) setLoadError(loadErrorMessage ?? errorMessage);
      } finally {
        if (!cancelled) setSettledKey(refreshKey);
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

    const selected = keys
      ? Object.fromEntries(keys.map((key) => [key, values[key] ?? defaults?.[key] ?? ""]))
      : values;
    const payload = preparePayload ? preparePayload(selected) : selected;

    const validationError = validate?.(payload) ?? null;
    if (validationError) {
      failSave(validationError);
      return;
    }

    // The guard: a second submit while one is in flight is a no-op, and the
    // pending state clears the previous banner without a separate setMessage.
    if (!startSave()) return;

    try {
      await adminUpdateSettings(payload);
      succeedSave();
    } catch {
      failSave(errorMessage);
    }
  }, [enabled, keys, values, defaults, validate, preparePayload, errorMessage, loading, loadError, failSave, startSave, succeedSave]);

  const refetch = useCallback(() => setRequest((current) => ({ ...current, key: current.key + 1 })), []);

  const saving = actionState.status === "pending";
  const message =
    actionState.status === "succeeded"
      ? successMessage
      : actionState.status === "failed"
        ? actionState.message
        : null;

  return {
    values,
    setValue,
    loading,
    saving,
    status: actionState.status,
    message,
    loadError,
    save,
    refetch,
    raw,
  };
}
