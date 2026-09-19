"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";

import type { Dispatch, SetStateAction } from "react";

export interface UseResourceFormOptions<TForm> {
  /** Initial form state (also the create-mode shape). */
  initial: TForm;
  /** Edit-mode loader (omit in create mode). Runs once on mount. */
  load?: () => Promise<TForm>;
  loadErrorMessage: string;
  /** Navigation target after a successful submit. */
  successPath: string;
  saveErrorMessage?: string;
  /** Optional error mapper (e.g. ValidationError field joins). */
  mapSaveError?: (err: unknown) => string;
}

export interface UseResourceFormResult<TForm> {
  form: TForm;
  setForm: Dispatch<SetStateAction<TForm>>;
  setField: <K extends keyof TForm>(key: K, value: TForm[K]) => void;
  loading: boolean;
  saving: boolean;
  error: string | null;
  setError: (message: string | null) => void;
  submit: (run: () => Promise<unknown>) => Promise<void>;
}

export function useResourceForm<TForm>({
  initial,
  load,
  loadErrorMessage,
  successPath,
  saveErrorMessage = "Gagal menyimpan",
  mapSaveError,
}: UseResourceFormOptions<TForm>): UseResourceFormResult<TForm> {
  const router = useRouter();
  const [form, setForm] = useState<TForm>(initial);
  const [loading, setLoading] = useState(!!load);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadRef = useRef(load);
  loadRef.current = load;
  const loadErrorRef = useRef(loadErrorMessage);
  loadErrorRef.current = loadErrorMessage;

  useEffect(() => {
    const loader = loadRef.current;
    if (!loader) return;

    let cancelled = false;
    setLoading(true);
    loader()
      .then((data) => {
        if (!cancelled) setForm(data);
      })
      .catch(() => {
        if (!cancelled) setError(loadErrorRef.current);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const setField = useCallback(<K extends keyof TForm>(key: K, value: TForm[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  }, []);

  const submit = useCallback(
    async (run: () => Promise<unknown>) => {
      setSaving(true);
      setError(null);
      try {
        await run();
        router.push(successPath);
      } catch (err) {
        setError(
          mapSaveError
            ? mapSaveError(err)
            : err instanceof Error && err.message
              ? err.message
              : saveErrorMessage,
        );
      } finally {
        setSaving(false);
      }
    },
    [router, successPath, saveErrorMessage, mapSaveError],
  );

  return { form, setForm, setField, loading, saving, error, setError, submit };
}
