"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";

import { useAsyncAction } from "@/hooks/use-async-action";

import type { Dispatch, SetStateAction } from "react";

export interface UseResourceFormOptions<TForm> {
  /** Initial form state (also the create-mode shape). */
  initial: TForm;
  /** Edit-mode loader (omit in create mode). Runs on mount and on loadKey change. */
  load?: () => Promise<TForm>;
  /**
   * Stable resource key (e.g. the record id). When the editor stays mounted
   * while navigating between dynamic edit URLs, a key change reruns the
   * loader for the new record. Omit to keep mount-once behavior.
   */
  loadKey?: string | number;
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
  loadKey,
  loadErrorMessage,
  successPath,
  saveErrorMessage = "Gagal menyimpan",
  mapSaveError,
}: UseResourceFormOptions<TForm>): UseResourceFormResult<TForm> {
  const router = useRouter();
  const [form, setForm] = useState<TForm>(initial);
  const [loading, setLoading] = useState(!!load);
  // Two error writers exist here — the loader and client-side validation — plus
  // the save transition. `formError` wins when set so a validation message is
  // never hidden behind a stale save failure.
  const [formError, setFormError] = useState<string | null>(null);
  const {
    state: saveState,
    start: startSave,
    succeed: succeedSave,
    fail: failSave,
    reset: resetSave,
  } = useAsyncAction();
  const saving = saveState.status === "pending";
  const error = formError ?? (saveState.status === "failed" ? saveState.message : null);

  const loadRef = useRef(load);
  const loadErrorRef = useRef(loadErrorMessage);
  const mountedRef = useRef(true);

  // Ref sync lives in an effect (never during render) so react-hooks/refs
  // passes. Declared before the load effect so a loadKey change always reads
  // the latest loader.
  useEffect(() => {
    loadRef.current = load;
    loadErrorRef.current = loadErrorMessage;
  });

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    const loader = loadRef.current;
    if (!loader) return;

    let cancelled = false;
    setLoading(true);
    // Route through the promise chain so a synchronously-throwing loader
    // shares the async catch path instead of escaping the effect.
    Promise.resolve()
      .then(() => loader())
      .then((data) => {
        if (!cancelled) setForm(data);
      })
      .catch(() => {
        if (!cancelled) setFormError(loadErrorRef.current);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
    // load/loadErrorMessage are read via refs (synced above); loadKey is the
    // only intentional retrigger.
  }, [loadKey]);

  const setField = useCallback(<K extends keyof TForm>(key: K, value: TForm[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  }, []);

  const setError = useCallback(
    (message: string | null) => {
      setFormError(message);
      // Clearing a dismissed save failure leaves the machine in `failed`, which
      // would keep the message on screen. Never reset mid-flight: that would
      // re-open the guard while a request is still running.
      if (message === null && saveState.status === "failed") resetSave();
    },
    [saveState.status, resetSave],
  );

  const submit = useCallback(
    async (run: () => Promise<unknown>) => {
      // One guard for the whole app: start() refuses while a run is pending, so
      // a double click cannot send two requests.
      if (!startSave()) return;
      setFormError(null);
      try {
        await run();
        succeedSave();
        if (!mountedRef.current) return;
        router.push(successPath);
      } catch (err) {
        if (mapSaveError) {
          failSave(mapSaveError(err));
        } else {
          // ?? semantics: any string message wins (even ""), else the fallback.
          const m = (err as { message?: unknown } | null | undefined)?.message;
          failSave(typeof m === "string" ? m : saveErrorMessage);
        }
      }
    },
    [router, successPath, saveErrorMessage, mapSaveError, startSave, succeedSave, failSave],
  );

  return { form, setForm, setField, loading, saving, error, setError, submit };
}
