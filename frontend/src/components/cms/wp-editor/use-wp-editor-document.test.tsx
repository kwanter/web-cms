import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { EditorDirtyProvider, useEditorDirty } from "@/components/cms/editor-dirty";
import { useWpEditorDocument } from "@/components/cms/wp-editor/use-wp-editor-document";
import { loadWpEditorDocument, saveWpEditorDocument } from "@/components/cms/wp-editor/wp-editor-api";
import { primarySaveStatus } from "@/components/cms/wp-editor/wp-publication";

import type { WpEditorDocument } from "@/components/cms/wp-editor/wp-editor-types";

const { replace } = vi.hoisted(() => ({ replace: vi.fn() }));

vi.mock("next/navigation", () => ({ useRouter: () => ({ replace }) }));

vi.mock("@/components/cms/wp-editor/wp-editor-api", () => ({
  createEmptyWpDocument: (type: "post" | "page"): WpEditorDocument => ({
    type,
    title: "",
    slug: "",
    excerpt: "",
    contentHtml: "",
    status: "draft",
    publishedAt: null,
    typeCategory: "",
    categories: [],
    tags: [],
    featuredImagePath: null,
    videoUrl: null,
    pdfViewerEnabled: true,
  }),
  loadWpEditorDocument: vi.fn(),
  saveWpEditorDocument: vi.fn(),
  previewWpEditorDocument: vi.fn(),
}));


const SERVER_DOCUMENT: WpEditorDocument = {
  id: 7,
  type: "post",
  title: "Judul server",
  slug: "judul-server",
  excerpt: "",
  contentHtml: "<p>isi</p>",
  status: "published",
  publishedAt: "2026-11-01T00:00:00Z",
  typeCategory: "berita",
  categories: [],
  tags: [],
  featuredImagePath: null,
  videoUrl: null,
  pdfViewerEnabled: true,
};

function renderEditor(id?: number) {
  return renderHook(
    () => ({ editor: useWpEditorDocument("post", id), dirty: useEditorDirty().isDirty }),
    { wrapper: EditorDirtyProvider },
  );
}

beforeEach(() => {
  vi.clearAllMocks();
});

afterEach(cleanup);

describe("useWpEditorDocument dirty protection", () => {
  it("keeps the navigation guard while a save is in flight", async () => {
    vi.mocked(loadWpEditorDocument).mockResolvedValue(SERVER_DOCUMENT);
    const pendingSave = Promise.withResolvers<WpEditorDocument>();
    vi.mocked(saveWpEditorDocument).mockReturnValue(pendingSave.promise);

    const { result } = renderEditor(7);
    await waitFor(() => expect(result.current.editor.isLoading).toBe(false));

    act(() => result.current.editor.updateDocument({ title: "Judul baru" }));
    expect(result.current.dirty).toBe(true);

    let saving!: Promise<WpEditorDocument>;
    act(() => {
      saving = result.current.editor.save();
    });

    expect(result.current.editor.saveState).toBe("saving");
    expect(result.current.dirty).toBe(true);

    await act(async () => {
      pendingSave.resolve(SERVER_DOCUMENT);
      await saving;
    });
    expect(result.current.dirty).toBe(false);
  });

  it("keeps the guard after a failed save so unsaved work is not abandoned", async () => {
    vi.mocked(loadWpEditorDocument).mockResolvedValue(SERVER_DOCUMENT);
    vi.mocked(saveWpEditorDocument).mockRejectedValue(new Error("API error 500"));

    const { result } = renderEditor(7);
    await waitFor(() => expect(result.current.editor.isLoading).toBe(false));

    act(() => result.current.editor.updateDocument({ title: "Judul baru" }));
    await act(async () => {
      await expect(result.current.editor.save()).rejects.toThrow("API error 500");
    });

    expect(result.current.editor.saveState).toBe("error");
    expect(result.current.dirty).toBe(true);
  });
});

describe("useWpEditorDocument concurrency", () => {
  it("coalesces concurrent saves onto one request", async () => {
    vi.mocked(loadWpEditorDocument).mockResolvedValue(SERVER_DOCUMENT);
    const pendingSave = Promise.withResolvers<WpEditorDocument>();
    vi.mocked(saveWpEditorDocument).mockReturnValue(pendingSave.promise);

    const { result } = renderEditor(7);
    await waitFor(() => expect(result.current.editor.isLoading).toBe(false));

    let first!: Promise<WpEditorDocument>;
    let second!: Promise<WpEditorDocument>;
    act(() => {
      first = result.current.editor.save();
      second = result.current.editor.save();
    });

    expect(saveWpEditorDocument).toHaveBeenCalledTimes(1);
    expect(second).toBe(first);

    await act(async () => {
      pendingSave.resolve(SERVER_DOCUMENT);
      await first;
    });
  });

  it("does not overwrite edits typed while the save was in flight", async () => {
    vi.mocked(loadWpEditorDocument).mockResolvedValue(SERVER_DOCUMENT);
    const pendingSave = Promise.withResolvers<WpEditorDocument>();
    vi.mocked(saveWpEditorDocument).mockReturnValue(pendingSave.promise);

    const { result } = renderEditor(7);
    await waitFor(() => expect(result.current.editor.isLoading).toBe(false));

    act(() => result.current.editor.updateDocument({ title: "Versi terkirim" }));
    let saving!: Promise<WpEditorDocument>;
    act(() => {
      saving = result.current.editor.save();
    });
    act(() => result.current.editor.updateDocument({ title: "Versi lebih baru" }));

    await act(async () => {
      pendingSave.resolve({ ...SERVER_DOCUMENT, title: "Versi terkirim" });
      await saving;
    });

    expect(result.current.editor.document.title).toBe("Versi lebih baru");
    expect(result.current.editor.saveState).toBe("dirty");
    expect(result.current.dirty).toBe(true);
  });

  it("adopts the created id even when the save response is superseded", async () => {
    const pendingSave = Promise.withResolvers<WpEditorDocument>();
    vi.mocked(saveWpEditorDocument).mockReturnValue(pendingSave.promise);

    const { result } = renderEditor();
    act(() => result.current.editor.updateDocument({ title: "Draft baru" }));
    let saving!: Promise<WpEditorDocument>;
    act(() => {
      saving = result.current.editor.save();
    });
    act(() => result.current.editor.updateDocument({ title: "Draft lebih baru" }));

    await act(async () => {
      pendingSave.resolve({ ...SERVER_DOCUMENT, id: 42, title: "Draft baru" });
      await saving;
    });

    expect(result.current.editor.document.id).toBe(42);
    expect(result.current.editor.document.title).toBe("Draft lebih baru");
  });

  it("refuses to save while the document is still loading", async () => {
    const pendingLoad = Promise.withResolvers<WpEditorDocument>();
    vi.mocked(loadWpEditorDocument).mockReturnValue(pendingLoad.promise);

    const { result } = renderEditor(7);

    await act(async () => {
      await expect(result.current.editor.save()).rejects.toThrow(/masih dimuat/);
    });
    expect(saveWpEditorDocument).not.toHaveBeenCalled();
  });
});

describe("useWpEditorDocument stale responses", () => {
  it("keeps edits typed while the read was in flight", async () => {
    const pendingLoad = Promise.withResolvers<WpEditorDocument>();
    vi.mocked(loadWpEditorDocument).mockReturnValue(pendingLoad.promise);

    const { result } = renderEditor(7);
    act(() => result.current.editor.updateDocument({ title: "Ketik awal" }));

    await act(async () => {
      pendingLoad.resolve(SERVER_DOCUMENT);
      await pendingLoad.promise;
    });

    expect(result.current.editor.document.title).toBe("Ketik awal");
    expect(result.current.editor.document.slug).toBe("ketik-awal");
    expect(result.current.editor.document.id).toBe(7);
    expect(result.current.dirty).toBe(true);
  });

  it("does not navigate after the editor was left", async () => {
    const pendingSave = Promise.withResolvers<WpEditorDocument>();
    vi.mocked(saveWpEditorDocument).mockReturnValue(pendingSave.promise);

    const { result, unmount } = renderEditor();
    act(() => result.current.editor.updateDocument({ title: "Draft" }));
    let saving!: Promise<WpEditorDocument>;
    act(() => {
      saving = result.current.editor.save();
    });

    unmount();
    await act(async () => {
      pendingSave.resolve({ ...SERVER_DOCUMENT, id: 42 });
      await saving;
    });

    expect(replace).not.toHaveBeenCalled();
  });
});

describe("useWpEditorDocument publication status", () => {
  it("refuses to save a scheduled record without a date", async () => {
    vi.mocked(loadWpEditorDocument).mockResolvedValue(SERVER_DOCUMENT);

    const { result } = renderEditor(7);
    await waitFor(() => expect(result.current.editor.isLoading).toBe(false));

    act(() => result.current.editor.updateDocument({ status: "scheduled", publishedAt: null }));

    let attempt!: Promise<WpEditorDocument>;
    act(() => {
      attempt = result.current.editor.save();
    });

    await expect(attempt).rejects.toThrow(
      "Status Scheduled memerlukan tanggal jadwal publish.",
    );
    expect(saveWpEditorDocument).not.toHaveBeenCalled();
    expect(result.current.editor.error).toBe(
      "Status Scheduled memerlukan tanggal jadwal publish.",
    );
    // The work is still unsaved, so the navigation guard must stay on.
    expect(result.current.dirty).toBe(true);
  });

  it("saves a scheduled record once it has a date", async () => {
    vi.mocked(loadWpEditorDocument).mockResolvedValue(SERVER_DOCUMENT);
    vi.mocked(saveWpEditorDocument).mockImplementation((doc) =>
      Promise.resolve({ ...doc, id: 7 }),
    );

    const { result } = renderEditor(7);
    await waitFor(() => expect(result.current.editor.isLoading).toBe(false));

    act(() =>
      result.current.editor.updateDocument({
        status: "scheduled",
        publishedAt: "2026-12-01T09:00",
      }),
    );

    await act(async () => {
      await result.current.editor.save();
    });

    expect(vi.mocked(saveWpEditorDocument).mock.calls[0][0]).toMatchObject({
      status: "scheduled",
      publishedAt: "2026-12-01T09:00",
    });
  });

  it("keeps the scheduled status when the primary action saves", async () => {
    vi.mocked(loadWpEditorDocument).mockResolvedValue({
      ...SERVER_DOCUMENT,
      status: "scheduled",
      publishedAt: "2026-12-01T09:00",
    });
    vi.mocked(saveWpEditorDocument).mockImplementation((doc) =>
      Promise.resolve({ ...doc, id: 7 }),
    );

    const { result } = renderEditor(7);
    await waitFor(() => expect(result.current.editor.isLoading).toBe(false));

    await act(async () => {
      await result.current.editor.save(primarySaveStatus(result.current.editor.document.status));
    });

    expect(vi.mocked(saveWpEditorDocument).mock.calls[0][0].status).toBe("scheduled");
  });
});
