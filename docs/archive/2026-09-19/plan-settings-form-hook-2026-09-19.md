# Settings Family Hook (P2 continue) — Implementation Plan

> **For agentic workers:** REQUIRED: Use subagent-per-task execution (recommended) or the plans skill execute mode, task-by-task. Steps use checkbox (`- [ ]`) syntax.

**Goal:** Extract the settings-family load/save flow into a shared `useSettingsForm` hook and migrate the four pages (settings, accessibility, text-to-speech, maklumat-pelayanan) onto it — killing the repeated async-load + message-quartet + client-save boilerplate while preserving every page-specific control.

**Architecture:** `useSettingsForm({ keys?, defaults?, transform?, validate?, successMessage, errorMessage })` owns: fetch `adminRequest<Record<string, Setting[]>>("admin/settings")`, flatten `Object.values(...).flat()`, filter by `keys` (omitted = accept all, for the settings page's dynamic set), per-key `transform` on load, defaults-merge, `values/setValue/loading/saving/message/loadError/save/refetch/raw`. `save()` sends exactly `keys` (with defaults fallback) or the whole `values` map, runs optional `validate` first, and maps success/failure to the page's copy. Page-specific pieces stay page-side: settings' tab grouping, accessibility's preview, TTS's voice test + JSON validation, maklumat's auth gate + uploads.

**Tech Stack:** React 19, Next.js 16, Vitest 3 + Testing Library (`renderHook`).

**Sources:** Audit deep-dive P2 (settings family duplication); pattern map 2026-09-19 (verified line refs in the plan).

## Global Constraints

- Branch: `feature/settings-form-hook-2026-09-19` **stacked on** `feature/admin-ui-followup-2026-09-19` (unmerged — integration order: parents first).
- Behavior-preserving: same endpoints, same messages, same payloads (all-keys vs fixed-keys per page is preserved by the `keys` option).
- Messages stay page-copy props; success/failure detection stays `message`-string based (pages style by `includes("berhasil")`).
- Apply `import/order` proactively (type imports last) — has bitten every prior task. `npm run lint` must pass before each commit.
- Conventional commits; stage specific files only; never touch `.opencode.json` / `backend/composer.lock`.

## Pre-flight facts (verified 2026-09-19)

- No `adminGetSettings` client fn exists — every page calls `adminRequest<Record<string, Setting[]>>("admin/settings")` directly (A:35, B:43, C:34, D:63).
- `adminUpdateSettings(settings: Record<string,string>): Promise<{message:string}>` (`cms-admin/crud.ts:32-40`) → `PUT admin/settings` body `{settings:[{key,value}…]}`.
- Save payloads: A sends all loaded values (A:65); B/C send their fixed key lists with defaults fallback (B:65, C:55); D sends exactly 2 image keys (D:117-120).
- Load transforms: A groups via its own mapper (A:46-58); B/C/D flatten + filter + defaults-merge (B:51-55, C:42-46, D:79-85); C pretty-prints `tts_ignore_selectors` JSON (C:44).
- Messages: A:66/68, B:66/68, C:57/59, D:121/123 (+ D load-error at D:89-91). C pre-validates JSON (C:55-56) and aborts with its error copy.
- No co-located tests exist for any of the four pages.
- `useAdminResource` covers load-lifecycle only; it is NOT used by these pages — the new hook owns load, matching the pages' current direct-fetch style.

## File Structure

- Create: `frontend/src/hooks/use-settings-form.ts` + `use-settings-form.test.ts`
- Modify: `frontend/src/app/cms/dashboard/settings/page.tsx` (+ new `page.test.tsx`)
- Modify: `frontend/src/app/cms/dashboard/accessibility/page.tsx` (+ new `page.test.tsx`)
- Modify: `frontend/src/app/cms/dashboard/text-to-speech/page.tsx` (+ new `page.test.tsx`)
- Modify: `frontend/src/app/cms/dashboard/maklumat-pelayanan/page.tsx` (+ new `page.test.tsx`)

---

### Task 0: Branch + baseline

```bash
cd /Users/macbook/Developer/php/web-cms
git checkout feature/admin-ui-followup-2026-09-19
git checkout -b feature/settings-form-hook-2026-09-19
cd frontend && npm run typecheck && npm run test    # green; expect 502
```

---

### Task 1: `useSettingsForm` hook + tests

**Files:** Create `frontend/src/hooks/use-settings-form.ts` + `use-settings-form.test.ts`

- [ ] **Step 1: Write the failing test** — `use-settings-form.test.ts`, mocking the client partially:

```ts
import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/cms-admin-client", () => ({
  adminRequest: vi.fn(),
  adminUpdateSettings: vi.fn().mockResolvedValue({ message: "ok" }),
}));

import { adminRequest, adminUpdateSettings } from "@/lib/cms-admin-client";

import { useSettingsForm } from "./use-settings-form";

const WIRE = {
  general: [
    { key: "site_name", value: "PN Grogot" },
    { key: "tts_ignore_selectors", value: '["a","b"]' },
    { key: "unrelated_key", value: "x" },
  ],
};

describe("useSettingsForm", () => {
  beforeEach(() => vi.clearAllMocks());

  it("flattens, filters by keys, transforms and merges defaults", async () => {
    vi.mocked(adminRequest).mockResolvedValue(WIRE);

    const { result } = renderHook(() =>
      useSettingsForm({
        keys: ["site_name", "tts_ignore_selectors"],
        defaults: { site_name: "Default" },
        transform: (key, value) => (key === "tts_ignore_selectors" ? `pretty:${value}` : value),
        successMessage: "ok-msg",
        errorMessage: "err-msg",
      }),
    );

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.values).toEqual({
      site_name: "PN Grogot",
      tts_ignore_selectors: 'pretty:["a","b"]',
    });
    expect(result.current.values).not.toHaveProperty("unrelated_key");
  });

  it("accepts all keys and exposes raw when keys is omitted", async () => {
    vi.mocked(adminRequest).mockResolvedValue(WIRE);

    const { result } = renderHook(() =>
      useSettingsForm({ successMessage: "ok-msg", errorMessage: "err-msg" }),
    );

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.values).toEqual({
      site_name: "PN Grogot",
      tts_ignore_selectors: '["a","b"]',
      unrelated_key: "x",
    });
    expect(result.current.raw).toEqual(WIRE);
  });

  it("saves exactly the managed keys with defaults fallback", async () => {
    vi.mocked(adminRequest).mockResolvedValue(WIRE);

    const { result } = renderHook(() =>
      useSettingsForm({
        keys: ["site_name", "missing_key"],
        defaults: { missing_key: "fallback" },
        successMessage: "ok-msg",
        errorMessage: "err-msg",
      }),
    );

    await waitFor(() => expect(result.current.loading).toBe(false));
    await act(async () => {
      await result.current.save();
    });

    expect(adminUpdateSettings).toHaveBeenCalledWith({
      site_name: "PN Grogot",
      missing_key: "fallback",
    });
    expect(result.current.message).toBe("ok-msg");
  });

  it("aborts the save when validate returns a message", async () => {
    vi.mocked(adminRequest).mockResolvedValue(WIRE);

    const { result } = renderHook(() =>
      useSettingsForm({
        validate: () => "invalid!",
        successMessage: "ok-msg",
        errorMessage: "err-msg",
      }),
    );

    await waitFor(() => expect(result.current.loading).toBe(false));
    await act(async () => {
      await result.current.save();
    });

    expect(adminUpdateSettings).not.toHaveBeenCalled();
    expect(result.current.message).toBe("invalid!");
  });

  it("maps client failures to errorMessage and load failures to loadError", async () => {
    vi.mocked(adminRequest).mockRejectedValueOnce(new Error("down"));

    const { result } = renderHook(() =>
      useSettingsForm({ successMessage: "ok-msg", errorMessage: "err-msg" }),
    );

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.loadError).toBe("err-msg");

    vi.mocked(adminRequest).mockResolvedValue(WIRE);
    act(() => result.current.refetch());
    await waitFor(() => expect(result.current.loading).toBe(false));

    vi.mocked(adminUpdateSettings).mockRejectedValueOnce(new Error("nope"));
    await act(async () => {
      await result.current.save();
    });
    expect(result.current.message).toBe("err-msg");
  });

  it("updates a single value with setValue", async () => {
    vi.mocked(adminRequest).mockResolvedValue(WIRE);

    const { result } = renderHook(() =>
      useSettingsForm({ successMessage: "ok-msg", errorMessage: "err-msg" }),
    );

    await waitFor(() => expect(result.current.loading).toBe(false));
    act(() => result.current.setValue("site_name", "Baru"));
    expect(result.current.values.site_name).toBe("Baru");
  });
});
```

- [ ] **Step 2: Run RED** — `cd frontend && npm run test -- use-settings-form` (module missing).
- [ ] **Step 3: Implement the hook** — `frontend/src/hooks/use-settings-form.ts`:

```ts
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
```

- [ ] **Step 4: GREEN + lint + commit** — `npm run test -- use-settings-form` (6 pass), `npm run lint`; commit `refactor(cms): add useSettingsForm hook for the settings family`.

---

### Task 2: Migrate `settings/page.tsx`

**Files:** page + new `page.test.tsx`

- [ ] **Step 1: Regression test first (GREEN on current page)** — mirror the posts pattern; mock `adminRequest` for `/admin/settings` with a grouped wire payload and assert (a) a loaded value renders in its input, (b) clicking "Simpan Semua" calls `adminUpdateSettings` with the full loaded `values` map.
- [ ] **Step 2: Migrate** — replace `saving`/`values`/`message` state + the load effect with `useSettingsForm({ successMessage: "Pengaturan berhasil disimpan.", errorMessage: "Gagal menyimpan pengaturan.", loadErrorMessage: "Gagal memuat pengaturan." })` (keys omitted = all). Build `groups` from `raw` via the page's EXISTING mapper (keep `GROUP_LABELS`/`FRIENDLY_LABELS`/title-case fallback). Inputs call `setValue(key, v)`; save button calls `save` and disables on `saving` or a set `loadError`; the message card surfaces `message ?? loadError`.
- [ ] **Step 3: Verify** — test green post-migration; typecheck; lint. Commit `refactor(cms): migrate settings page onto useSettingsForm`.

---

### Task 3: Migrate `accessibility` + `text-to-speech`

**Files:** 2 pages + 2 tests

- [ ] **Step 1: Regression tests first** for both pages (load renders a value; save calls `adminUpdateSettings` with the page's fixed key set incl. defaults fallback).
- [ ] **Step 2: Migrate**
  - Accessibility: `useSettingsForm({ keys: KEYS, defaults, successMessage: "Pengaturan aksesibilitas berhasil disimpan.", errorMessage: "Gagal menyimpan pengaturan aksesibilitas.", loadErrorMessage: "Gagal memuat pengaturan aksesibilitas." })` — keep `parseBool`, controls, and the preview card; replace the load effect + `values/saving/message`; render `message ?? loadError` and disable Save while `loadError`.
  - TTS: `keys: KEYS` (10), `transform: (key, value) => key === "tts_ignore_selectors" ? <existing pretty-print>(value) : value`, `validate: (payload) => { try { const parsed = JSON.parse(payload.tts_ignore_selectors || "[]"); if (Array.isArray(parsed) && parsed.every((item) => typeof item === "string")) return null; } catch {} return "Gagal menyimpan. Pastikan daftar selector berbentuk JSON array."; }`, `loadErrorMessage: "Gagal memuat pengaturan text to speech."`, messages per page copy; keep `testVoice()` and the provider notes card.
- [ ] **Step 3: Verify + commit** — `refactor(cms): migrate accessibility/TTS pages onto useSettingsForm`.

---

### Task 4: Migrate `maklumat-pelayanan`

**Files:** page + new test

- [ ] **Step 1: Regression test first** — with `useAuth` mocked as admin_it: load renders the image preview fallback; save row calls `adminUpdateSettings` with exactly `{maklumat_publik_image, maklumat_informasi_image}`.
- [ ] **Step 2: Migrate** — `useSettingsForm({ keys: ["maklumat_publik_image", "maklumat_informasi_image"], defaults: defaultValues, enabled: isAdminIt, successMessage: "<existing>", errorMessage: "<existing>", loadErrorMessage: "Gagal memuat pengaturan Maklumat Pelayanan." })`; keep the `isAdminIt` access-denied gate, `adminUploadImage` handler (calls `setValue` with the returned url/path), `uploadingKey` state, and the `useMemo` preview logic. Render `uploadMessage ?? message ?? loadError` so fresh action feedback is not masked by a stale load error, and disable Save while `loadError`.
- [ ] **Step 3: Verify + commit** — `refactor(cms): migrate maklumat-pelayanan page onto useSettingsForm`.

---

### Task 5: Full gates + archive

- [ ] **Step 1:** `cd frontend && npm run typecheck && npm run test && npm run lint` (expect 502 + 6 hook + 8 page tests = 516; record actual).
- [ ] **Step 2:** Archive: `ops/scripts/archive-plan.sh plan-settings-form-hook-2026-09-19.md` + commit `docs: archive completed settings form hook plan`.

## Out of scope

- **Editors** resource-form hook (application/survey/statistic/gallery/user editors) — the biggest remaining P2 item; own plan after this.
- `statistic-delete-dialog.tsx` consolidation onto `ResourceDeleteDialog`.
- `AdminListShell` migration of the four pages touched here.

## Self-review

- **Coverage:** all four pages covered with per-page specifics explicitly preserved (A grouping/tabs, B preview, C voice test + JSON validation, D auth/upload/preview); the shared quartet is fully hook-owned; payload semantics per page are reproduced by `keys`/`defaults` handling (all-keys for A, fixed-keys+fallback for B/C/D). Tests: 6 hook + 2/page. Gates + archive in T5. Deferred items listed.
- **Placeholders:** none — hook and hook-test code complete; page migrations reference exact line-anchored behaviors from the verified pattern map; message copy is quoted or explicitly "existing copy from the file" for D.
- **Type consistency:** `WireSetting/WireSettings` match the pages' existing `adminRequest` generics; `save()`'s payload shape matches `adminUpdateSettings(Record<string,string>)`; `UseSettingsFormResult` fields cover every usage referenced in the migration steps.
