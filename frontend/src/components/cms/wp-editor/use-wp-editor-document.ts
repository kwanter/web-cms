"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { useEditorDirty } from "@/components/cms/editor-dirty";
import { createEmptyWpDocument, loadWpEditorDocument, previewWpEditorDocument, saveWpEditorDocument } from "@/components/cms/wp-editor/wp-editor-api";
import {
  INITIAL_WP_EDITOR_LIFECYCLE,
  transitionWpEditorLifecycle,
  wpSaveStateFor,
} from "@/components/cms/wp-editor/wp-editor-lifecycle";
import { publicationProblem } from "@/components/cms/wp-editor/wp-publication";

import type { WpEditorLifecycle } from "@/components/cms/wp-editor/wp-editor-lifecycle";
import type { WpContentType, WpDocumentPatch, WpEditorDocument, WpStatus } from "@/components/cms/wp-editor/wp-editor-types";

function slugify(value: string): string {
  return value
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 120);
}

/**
 * Keep the fields the user touched while the read was in flight, and take
 * everything else (identity included) from the server snapshot. Without this,
 * a slow GET overwrote whatever had been typed in the meantime.
 */
function mergeLocalEdits(
  loaded: WpEditorDocument,
  local: WpEditorDocument,
  edited: ReadonlySet<keyof WpDocumentPatch>,
  slugWasEdited: boolean,
): WpEditorDocument {
  const merged = { ...loaded };
  for (const key of edited) {
    (merged as Record<string, unknown>)[key] = local[key];
  }
  if (edited.has("title") && !slugWasEdited) merged.slug = local.slug;
  return merged;
}

export function useWpEditorDocument(type: WpContentType, id?: number) {
  const router = useRouter();
  const [document, setDocument] = useState<WpEditorDocument>(() => createEmptyWpDocument(type));
  const [lifecycle, setLifecycle] = useState<WpEditorLifecycle>(() =>
    id ? { ...INITIAL_WP_EDITOR_LIFECYCLE, activity: "loading" } : INITIAL_WP_EDITOR_LIFECYCLE,
  );
  const slugEdited = useRef(false);
  const mountedRef = useRef(true);
  const savingRef = useRef<Promise<WpEditorDocument> | null>(null);
  /** Bumped by every local edit, so an in-flight response can detect that it is stale. */
  const revisionRef = useRef(0);
  const editedKeysRef = useRef(new Set<keyof WpDocumentPatch>());
  const lifecycleRef = useRef(lifecycle);
  const { setDirty } = useEditorDirty();

  useEffect(() => {
    lifecycleRef.current = lifecycle;
  }, [lifecycle]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  // Mirror dirty state into the dashboard shell's nav guard (DirtyNavShell).
  // Read `dirty` directly: projecting it through the activity enum is what
  // used to drop the guard while a save ran or failed.
  useEffect(() => {
    setDirty(lifecycle.dirty);
    return () => setDirty(false);
  }, [lifecycle.dirty, setDirty]);

  useEffect(() => {
    if (!id) return;

    // A different record starts from a clean slate; stale revisions from the
    // previous document must not suppress this load.
    revisionRef.current = 0;
    editedKeysRef.current = new Set();
    slugEdited.current = false;
    setLifecycle((state) => transitionWpEditorLifecycle(state, { type: "loadStarted" }));

    let cancelled = false;

    loadWpEditorDocument(type, id)
      .then((loaded) => {
        if (cancelled) return;
        const superseded = revisionRef.current !== 0;
        setDocument((current) =>
          superseded
            ? mergeLocalEdits(loaded, current, editedKeysRef.current, slugEdited.current)
            : loaded,
        );
        if (!superseded) slugEdited.current = Boolean(loaded.slug);
        setLifecycle((state) =>
          transitionWpEditorLifecycle(state, { type: "loadSettled", superseded }),
        );
      })
      .catch((caught: unknown) => {
        if (cancelled) return;
        setLifecycle((state) =>
          transitionWpEditorLifecycle(state, {
            type: "loadFailed",
            message: caught instanceof Error ? caught.message : "Gagal memuat dokumen.",
          }),
        );
      });

    return () => {
      cancelled = true;
    };
  }, [id, type]);

  const updateDocument = useCallback((patch: WpDocumentPatch) => {
    setDocument((current) => {
      const next = { ...current, ...patch };
      if (patch.title !== undefined && !slugEdited.current) {
        next.slug = slugify(patch.title);
      }
      return next;
    });
    revisionRef.current += 1;
    for (const key of Object.keys(patch)) {
      editedKeysRef.current.add(key as keyof WpDocumentPatch);
    }
    setLifecycle((state) => transitionWpEditorLifecycle(state, { type: "edited" }));
  }, []);

  const updateSlug = useCallback((slug: string) => {
    slugEdited.current = true;
    updateDocument({ slug: slugify(slug) });
  }, [updateDocument]);

  const save = useCallback((nextStatus?: WpStatus): Promise<WpEditorDocument> => {
    // Coalesce concurrent callers (double click, preview while saving) onto the
    // one request already in flight instead of racing a second write.
    if (savingRef.current) return savingRef.current;
    if (lifecycleRef.current.activity === "loading") {
      return Promise.reject(new Error("Dokumen masih dimuat. Tunggu hingga selesai sebelum menyimpan."));
    }

    const targetStatus = nextStatus ?? document.status;
    const problem = publicationProblem({ status: targetStatus, publishedAt: document.publishedAt });
    if (problem) {
      setLifecycle((state) => transitionWpEditorLifecycle(state, { type: "failed", message: problem }));
      return Promise.reject(new Error(problem));
    }

    const revisionAtStart = revisionRef.current;
    setLifecycle((state) => transitionWpEditorLifecycle(state, { type: "saveStarted" }));

    const run = (async () => {
      try {
        const saved = await saveWpEditorDocument({
          ...document,
          status: targetStatus,
        });
        const superseded = revisionRef.current !== revisionAtStart;
        // Keep the newer local text, but adopt the created record's id so the
        // next save updates it instead of creating a duplicate.
        setDocument((current) => (superseded ? { ...current, id: saved.id ?? current.id } : saved));
        setLifecycle((state) =>
          transitionWpEditorLifecycle(state, { type: "saveSettled", superseded }),
        );
        if (!document.id && saved.id && mountedRef.current) {
          router.replace(`/cms/dashboard/${type === "post" ? "posts" : "pages"}/${saved.id}/edit`);
        }
        return saved;
      } catch (caught) {
        setLifecycle((state) =>
          transitionWpEditorLifecycle(state, {
            type: "failed",
            message: caught instanceof Error ? caught.message : "Gagal menyimpan dokumen.",
          }),
        );
        throw caught;
      }
    })();

    savingRef.current = run;
    const release = () => {
      if (savingRef.current === run) savingRef.current = null;
    };
    run.then(release, release);
    return run;
  }, [document, router, type]);

  // Native confirm on tab close / external navigation. In-app route changes
  // are guarded by DirtyNavShell in the dashboard layout (capture-phase click
  // interception on internal anchors, driven by EditorDirtyContext).
  useEffect(() => {
    if (!lifecycle.dirty) return;
    const warnUnsaved = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", warnUnsaved);
    return () => window.removeEventListener("beforeunload", warnUnsaved);
  }, [lifecycle.dirty]);

  const preview = useCallback(async () => {
    try {
      const target = document.id ? document : await save();
      const url = await previewWpEditorDocument(target);
      window.open(url, "_blank", "noopener,noreferrer");
    } catch (caught) {
      // The caller renders `error`; an unhandled rejection would leave the
      // operator with no feedback at all.
      setLifecycle((state) =>
        transitionWpEditorLifecycle(state, {
          type: "failed",
          message: caught instanceof Error ? caught.message : "Gagal membuka pratinjau.",
        }),
      );
    }
  }, [document, save]);

  const saveState = wpSaveStateFor(lifecycle, document.id !== undefined);

  return useMemo(() => ({
    document,
    error: lifecycle.error,
    isLoading: saveState === "loading",
    save,
    saveState,
    preview,
    updateDocument,
    updateSlug,
  }), [document, lifecycle.error, preview, save, saveState, updateDocument, updateSlug]);
}
