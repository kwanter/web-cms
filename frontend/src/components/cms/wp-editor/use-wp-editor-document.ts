"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { useEditorDirty } from "@/components/cms/editor-dirty";
import { createEmptyWpDocument, loadWpEditorDocument, previewWpEditorDocument, saveWpEditorDocument } from "@/components/cms/wp-editor/wp-editor-api";

import type { WpContentType, WpDocumentPatch, WpEditorDocument, WpSaveState, WpStatus } from "@/components/cms/wp-editor/wp-editor-types";

function slugify(value: string): string {
  return value
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 120);
}

export function useWpEditorDocument(type: WpContentType, id?: number) {
  const router = useRouter();
  const [document, setDocument] = useState<WpEditorDocument>(() => createEmptyWpDocument(type));
  const [saveState, setSaveState] = useState<WpSaveState>(id ? "loading" : "idle");
  const loadingKey = id ? `${type}:${id}` : null;
  const [error, setError] = useState<string | null>(null);
  const slugEdited = useRef(false);
  const { setDirty } = useEditorDirty();

  // Mirror dirty state into the dashboard shell's nav guard (DirtyNavShell).
  useEffect(() => {
    setDirty(saveState === "dirty");
    return () => setDirty(false);
  }, [saveState, setDirty]);

  useEffect(() => {
    let mounted = true;
    if (!id) {
      return () => {
        mounted = false;
      };
    }

    loadWpEditorDocument(type, id)
      .then((loaded) => {
        if (!mounted) return;
        setDocument(loaded);
        slugEdited.current = Boolean(loaded.slug);
        setSaveState("saved");
      })
      .catch((caught: unknown) => {
        if (!mounted) return;
        setError(caught instanceof Error ? caught.message : "Gagal memuat dokumen.");
        setSaveState("error");
      });

    return () => {
      mounted = false;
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
    setSaveState("dirty");
    setError(null);
  }, []);

  const updateSlug = useCallback((slug: string) => {
    slugEdited.current = true;
    updateDocument({ slug: slugify(slug) });
  }, [updateDocument]);

  const save = useCallback(async (nextStatus?: WpStatus) => {
    setSaveState("saving");
    setError(null);
    try {
      const saved = await saveWpEditorDocument({
        ...document,
        status: nextStatus ?? document.status,
      });
      setDocument(saved);
      setSaveState("saved");
      if (!document.id && saved.id) {
        router.replace(`/cms/dashboard/${type === "post" ? "posts" : "pages"}/${saved.id}/edit`);
      }
      return saved;
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : "Gagal menyimpan dokumen.";
      setError(message);
      setSaveState("error");
      throw caught;
    }
  }, [document, router, type]);

  // Native confirm on tab close / external navigation. In-app route changes
  // are guarded by DirtyNavShell in the dashboard layout (capture-phase click
  // interception on internal anchors, driven by EditorDirtyContext).
  useEffect(() => {
    if (saveState !== "dirty") return;
    const warnUnsaved = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", warnUnsaved);
    return () => window.removeEventListener("beforeunload", warnUnsaved);
  }, [saveState]);

  const preview = useCallback(async () => {
    const target = document.id ? document : await save();
    const url = await previewWpEditorDocument(target);
    window.open(url, "_blank", "noopener,noreferrer");
  }, [document, save]);

  return useMemo(() => ({
    document,
    error,
    isLoading: saveState === "loading",
    save,
    saveState,
    preview,
    updateDocument,
    updateSlug,
  }), [document, error, loadingKey, preview, save, saveState, updateDocument, updateSlug]);
}
