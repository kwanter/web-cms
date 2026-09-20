# Resource Form Hook (P2 final) — Implementation Plan

> **For agentic workers:** REQUIRED: Use subagent-per-task execution (recommended) or the plans skill execute mode, task-by-task. Steps use checkbox (`- [ ]`) syntax.

**Goal:** Extract the repeated editor lifecycle — initial `loading = isEditing`, `adminShow` load effect with load-error copy, `saving` flag, submit try/catch with `err.message ?? "Gagal menyimpan"`, `router.push(list)` on success — into `useResourceForm`, and migrate the five full-form editors onto it (application, survey, statistic, user, gallery). Fold in the last P2 cleanup: replace `statistic-delete-dialog.tsx` with the shared `ResourceDeleteDialog`.

**Architecture:** `useResourceForm<TForm>` owns form state + the four lifecycle concerns; each editor keeps its field JSX, validation, payload building, and API-call branches inside the `submit(run)` callback. Gallery absorbs its two divergences via options: `load` (edit-only loader closure) and `mapSaveError` (its `ValidationError` field-join branch); its FormData/media-library branches live inside `run`. `gallery-batch-editor` is explicitly excluded (different create-only shape, verified).

**Tech Stack:** React 19, Next.js 16, Vitest 5 + Testing Library.

**Sources:** Editors pattern map 2026-09-19 (verified line refs); audit P2 deep-dive (editor scaffolding duplication).

## Global Constraints

- Branch: `feature/resource-form-hook-2026-09-19` **stacked on** `feature/settings-form-hook-2026-09-19` (integration order: parents first).
- Behavior-preserving: identical client calls, payloads, redirects, validation, and error copy. The only structural change is where the lifecycle state lives.
- `load` runs once per mount (each `new`/`[id]/edit` route is a distinct page component) — do NOT add id deps.
- Apply `import/order` proactively; `npm run lint` green before every commit.
- Conventional commits; stage specific files only; never touch `.opencode.json` / `backend/composer.lock`.

## Pre-flight facts (verified 2026-09-19)

- Shared scaffold (all 5 editors): `{ xId?: number }` + `isEditing` (app 33/47, survey 56/62, stat 24/30, user 17/21, gallery 45/51); trio `saving/loading/error` (app 49-51, survey 64-66, stat 32-34, user 22-24, gallery 54-56); one `form` object (55/68/36/26/58); `useFormDirty` (65/90/48/34/72); load effect `.catch(() => setError("Gagal memuat X"))` (71-93/93-124/51-71/36-46/78-100); submit skeleton `setSaving → try update/create → push → catch err.message ?? "Gagal menyimpan"` (95-134/126-141/73-88/48-62/163-221).
- Divergences stay page-side: app `titleToSlug` + banner FormData (103-120); gallery client validation (165-170) + `ValidationError` join (211-217) + FormData branch (190) + library branch (194-201) + preview lifecycle (103-118); user password strip (52-53); survey static `EDUCATION_FIELDS` edu_* keys.
- Client fns: `adminShow<T>(resource, id)` `crud.ts:13`; `adminCreate<T>(resource, data)` `:17`; `adminUpdate<T>(resource, id, data)` `:21`; `adminFormRequest<T>(path, {method, formData})` `core.ts:326` (non-POST spoofed `_method`).
- Import sites: editors used only by their `new`/`[id]/edit`/`new-single` pages. No editor has tests. `gallery-batch-editor` shares none of the scaffold.

## File Structure

- Create: `frontend/src/hooks/use-resource-form.ts` + `use-resource-form.test.ts`
- Modify + test: `frontend/src/components/cms/{application-editor,survey-editor,statistic-editor,user-editor,gallery-editor}.tsx`
- Modify: `frontend/src/app/cms/dashboard/statistics/page.tsx`; delete `frontend/src/components/cms/statistic-delete-dialog.tsx` (T6)

---

### Task 0: Branch + baseline

```bash
cd /Users/macbook/Developer/php/web-cms
git checkout feature/settings-form-hook-2026-09-19
git checkout -b feature/resource-form-hook-2026-09-19
cd frontend && npm run typecheck && npm run test    # green; expect 516
```

---

### Task 1: `useResourceForm` hook + tests

**Files:** Create `frontend/src/hooks/use-resource-form.ts` + `use-resource-form.test.ts`

- [ ] **Step 1: Failing test** — `use-resource-form.test.ts`:

```ts
import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const pushMock = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: pushMock, replace: vi.fn() }),
}));

import { useResourceForm } from "./use-resource-form";

interface Form {
  title: string;
  slug: string;
}

const initial: Form = { title: "", slug: "" };

describe("useResourceForm", () => {
  beforeEach(() => pushMock.mockClear());

  it("create mode: loading starts false and no loader runs", () => {
    const { result } = renderHook(() =>
      useResourceForm<Form>({ initial, loadErrorMessage: "load-fail", successPath: "/list" }),
    );
    expect(result.current.loading).toBe(false);
    expect(result.current.form).toEqual(initial);
  });

  it("edit mode: runs the loader once and hydrates the form", async () => {
    const load = vi.fn().mockResolvedValue({ title: "Berita", slug: "berita" });
    const { result } = renderHook(() =>
      useResourceForm<Form>({ initial, load, loadErrorMessage: "load-fail", successPath: "/list" }),
    );

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(load).toHaveBeenCalledTimes(1);
    expect(result.current.form).toEqual({ title: "Berita", slug: "berita" });
  });

  it("edit mode: load failure maps to loadErrorMessage", async () => {
    const load = vi.fn().mockRejectedValue(new Error("500"));
    const { result } = renderHook(() =>
      useResourceForm<Form>({ initial, load, loadErrorMessage: "load-fail", successPath: "/list" }),
    );

    await waitFor(() => expect(result.current.error).toBe("load-fail"));
    expect(result.current.loading).toBe(false);
  });

  it("setField updates one key", () => {
    const { result } = renderHook(() =>
      useResourceForm<Form>({ initial, loadErrorMessage: "load-fail", successPath: "/list" }),
    );
    act(() => result.current.setField("title", "Judul"));
    expect(result.current.form.title).toBe("Judul");
    expect(result.current.form.slug).toBe("");
  });

  it("submit: runs the callback, navigates and clears saving", async () => {
    const run = vi.fn().mockResolvedValue(undefined);
    const { result } = renderHook(() =>
      useResourceForm<Form>({ initial, loadErrorMessage: "load-fail", successPath: "/cms/x" }),
    );

    await act(async () => {
      await result.current.submit(run);
    });

    expect(run).toHaveBeenCalledTimes(1);
    expect(pushMock).toHaveBeenCalledWith("/cms/x");
    expect(result.current.saving).toBe(false);
    expect(result.current.error).toBeNull();
  });

  it("submit: Error messages surface, non-Errors use the fallback copy", async () => {
    const { result } = renderHook(() =>
      useResourceForm<Form>({ initial, loadErrorMessage: "load-fail", successPath: "/list" }),
    );

    await act(async () => {
      await result.current.submit(() => Promise.reject(new Error("Boom")));
    });
    expect(result.current.error).toBe("Boom");

    await act(async () => {
      await result.current.submit(() => Promise.reject("nope"));
    });
    expect(result.current.error).toBe("Gagal menyimpan");
  });

  it("submit: mapSaveError overrides the message", async () => {
    const { result } = result0();
    await act(async () => {
      await result.current.submit(() => Promise.reject(new Error("x")));
    });
    expect(result.current.error).toBe("mapped!");
  });

  function result0() {
    return renderHook(() =>
      useResourceForm<Form>({
        initial,
        loadErrorMessage: "load-fail",
        successPath: "/list",
        mapSaveError: () => "mapped!",
      }),
    );
  }
});
```

- [ ] **Step 2: Run RED** — `npm run test -- use-resource-form`.
- [ ] **Step 3: Implement the hook** — `frontend/src/hooks/use-resource-form.ts`:

```ts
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
  const loadErrorRef = useRef(loadErrorMessage);
  const loadFiredRef = useRef(false);

  // Refs must not be written during render (react-hooks/refs) — sync them here.
  useEffect(() => {
    loadRef.current = load;
    loadErrorRef.current = loadErrorMessage;
  });

  useEffect(() => {
    const loader = loadRef.current;
    if (!loader) return;

    // Next App Router dev StrictMode remounts effects, invoking the loader
    // twice. Guard with an idempotence ref when single-request matters.
    if (loadFiredRef.current) return;
    loadFiredRef.current = true;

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
        // ?? semantics match the pre-hook baseline (err.message ?? "Gagal menyimpan"):
        // a string message is shown even when empty; anything else falls back.
        const message = (err as { message?: unknown } | null | undefined)?.message;
        setError(
          mapSaveError
            ? mapSaveError(err)
            : typeof message === "string"
              ? message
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
```

- [ ] **Step 4: GREEN + lint + commit** — 7 passing; commit `refactor(cms): add useResourceForm hook for editor lifecycle`.

---

### Task 2: `application-editor` migration

**Files:** editor + new test

- [ ] **Step 1: Regression test first (GREEN now)** — `application-editor.test.tsx`: render with `applicationId` mocked via `adminShow` (edit mode) asserting a loaded value renders; submit asserting `adminUpdate` + `router.push("/cms/dashboard/applications")`. Mock `next/navigation`, and `cms-admin-client` partially per repo pattern.
- [ ] **Step 2: Migrate** — hook call:
  ```tsx
  const { form, setForm, setField, loading, saving, error, setError, submit } = useResourceForm<AdminApplicationFormData>({
    initial: EMPTY_FORM,
    // adminShow<T> returns the resource directly (no envelope): request the
    // AdminResourceResponse envelope type and map res.data to form fields.
    // AdminApplicationFormData has no banner_path — banner preview stays separate.
    load: applicationId
      ? () =>
          adminShow<AdminResourceResponse<AdminApplication>>(
            "admin/applications",
            applicationId,
          ).then((res) => {
            const app = res.data;
            if (app.banner_path) {
              setBannerPreview(resolveAdminAssetUrl(app.banner_path));
            }
            return {
              name: app.name,
              slug: app.slug,
              description: app.description ?? "",
              url_link: app.url_link,
              category: app.category,
              location: app.location,
              is_active: app.is_active,
            };
          })
      : undefined,
    loadErrorMessage: "Gagal memuat aplikasi",
    successPath: "/cms/dashboard/applications",
  });
  ```
  (adapt the loader body to the page's EXISTING mapping — banner preview setup stays in the loader closure or a `.then` the page keeps; `titleToSlug` and the FormData banner branch stay inside the payload building + `submit(run)`).
- [ ] **Step 3: Verify + commit** — `refactor(cms): migrate application editor onto useResourceForm`.

---

### Task 3: `survey-editor` + `statistic-editor`

- [ ] **Step 1: Regression tests first** for both (load renders; submit → right `adminCreate/adminUpdate` + push). Survey keep `EDUCATION_FIELDS` static keys.
- [ ] **Step 2: Migrate both** — same recipe; load error copies `"Gagal memuat survei"` / `"Gagal memuat statistik"`; success paths `/cms/dashboard/surveys` / `/cms/dashboard/statistics`.
- [ ] **Step 3: Verify + commit** — `refactor(cms): migrate survey/statistic editors onto useResourceForm`.

---

### Task 4: `user-editor`

- [ ] **Step 1: Regression test first** (load renders; submit strips empty password when editing — assert payload).
- [ ] **Step 2: Migrate** — same recipe; keep the password-strip logic inside the payload building; load error `"Gagal memuat pengguna"`; path `/cms/dashboard/users`.
- [ ] **Step 3: Verify + commit** — `refactor(cms): migrate user editor onto useResourceForm`.

---

### Task 5: `gallery-editor`

- [ ] **Step 1: Regression tests first (GREEN now)** — (a) edit load renders a loaded title; (b) client validation: empty title blocks submit (error shown, NO client fn called); (c) submit (plain JSON branch) → right fn + push.
- [ ] **Step 2: Migrate** — hook call with `mapSaveError` for the `ValidationError` branch:
  ```tsx
  const { form, setField, loading, saving, error, setError, submit } = useResourceForm<AdminGalleryFormData>({
    initial: EMPTY_FORM,
    load: galleryId ? () => adminShow<AdminGalleryItem>("admin/gallery", galleryId).then(/* existing mapping incl. preview setup */) : undefined,
    loadErrorMessage: "Gagal memuat galeri",
    successPath: "/cms/dashboard/gallery",
    mapSaveError: (err) => err instanceof ValidationError && Object.keys(err.fieldErrors ?? {}).length > 0
      ? `Validasi gagal: ${Object.values(err.fieldErrors).flat().join(", ")}`
      : err instanceof Error && err.message ? err.message : "Gagal menyimpan",
  });
  ```
  (adapt to the page's EXISTING ValidationError handling shape — read lines 211-217 first). Keep: preview URL lifecycle effects, `MediaLibraryBrowser` branch, FormData branch, media-type reset — all inside `run`/page state.
- [ ] **Step 3: Verify + commit** — `refactor(cms): migrate gallery editor onto useResourceForm`.

---

### Task 6: Consolidate `statistic-delete-dialog`

**Files:** `frontend/src/app/cms/dashboard/statistics/page.tsx`; delete `frontend/src/components/cms/statistic-delete-dialog.tsx`; test updates

- [ ] **Step 1:** Read the statistics page's delete usage; replace `StatisticDeleteDialog` with `ResourceDeleteDialog` (same props mapping; if the page owns `deleteTarget/deleting` inline, also adopt `useResourceActions<AdminCaseStatistic>({ basePath: "admin/case-statistics", refetch })` following the follow-up plan's recipe).
- [ ] **Step 2:** Delete the now-unused `statistic-delete-dialog.tsx` (+ its test if one exists); grep for any remaining import.
- [ ] **Step 3:** Add/extend a statistics page delete regression test if none exists (mirror the applications pattern).
- [ ] **Step 4:** Verify + commit — `refactor(cms): consolidate statistic delete dialog onto shared component`.

---

### Task 7: Full gates + archive

- [ ] **Step 1:** `cd frontend && npm run typecheck && npm run test && npm run lint` (expect 516 + 7 hook + per-editor tests; record actual).
- [ ] **Step 2:** Archive: `ops/scripts/archive-plan.sh plan-resource-form-hook-2026-09-19.md` + commit `docs: archive completed resource form hook plan`.

## Out of scope

- `gallery-batch-editor.tsx` (create-only, different scaffold — verified; not a `useResourceForm` fit).
- Any backend changes; any new editor features.

## Self-review

- **Coverage:** all five scaffold-sharing editors migrated with per-editor uniqueness explicitly preserved (app slug/FormData, survey edu keys, user password strip, gallery validation/FormData/library/preview); the two gallery divergences are absorbed via hook options with exact mappings; `statistic-delete-dialog` consolidation completes the P2 dialog work; batch-editor excluded with reason. Tests: 7 hook + per-editor regression tests. Gates + archive in T7.
- **Placeholders:** none — hook + hook-test code complete; per-editor steps reference the verified line-anchored behaviors; loader closures adapt to each page's existing mapping (explicitly instructed to read first).
- **Type consistency:** `UseResourceFormResult` fields match every usage in the recipes; `submit(run)` receives the pages' existing API-call branches unchanged; `mapSaveError` signature matches gallery's `ValidationError` branch.
