import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/cms-admin-client", async () => {
  const actual = await vi.importActual<typeof import("@/lib/cms-admin-client")>(
    "@/lib/cms-admin-client",
  );
  return {
    ...actual,
    replaceMediaFile: vi.fn(),
  };
});

import { replaceMediaFile } from "@/lib/cms-admin-client";

import { FileReplaceModal } from "./file-replace-modal";

import type { AdminMediaFile } from "@/lib/cms-admin-types";

const file: AdminMediaFile = {
  id: 11,
  filename: "foto-lama.png",
  original_name: "foto-lama.png",
  mime_type: "image/png",
  size: 1024,
  disk: "public",
  path: "media/foto-lama.png",
  url: "/storage/media/foto-lama.png",
  is_favorite: false,
  uploaded_by: 1,
  is_image: true,
  is_pdf: false,
  is_video: false,
  created_at: "2026-08-01T00:00:00.000Z",
  updated_at: "2026-08-01T00:00:00.000Z",
};

const createObjectURL = vi.fn((source: Blob) => `blob:${(source as File).name}`);
const revokeObjectURL = vi.fn();
const onClose = vi.fn();
const onUpdate = vi.fn();

type ReplaceResult = Awaited<ReturnType<typeof replaceMediaFile>>;

function deferredReplace() {
  let resolve!: (value: ReplaceResult) => void;
  const promise = new Promise<ReplaceResult>((res) => {
    resolve = res;
  });
  return { promise, resolve };
}

const renderModal = (isOpen = true) => (
  <FileReplaceModal file={file} isOpen={isOpen} onClose={onClose} onUpdate={onUpdate} />
);

/** Radix renders the dialog through a portal, so query the document, not the container. */
const thumbnail = () => document.querySelector("img");

describe("FileReplaceModal local preview", () => {
  beforeEach(() => {
    createObjectURL.mockClear();
    revokeObjectURL.mockClear();
    onClose.mockClear();
    onUpdate.mockClear();
    Object.defineProperty(window.URL, "createObjectURL", {
      value: createObjectURL,
      configurable: true,
      writable: true,
    });
    Object.defineProperty(window.URL, "revokeObjectURL", {
      value: revokeObjectURL,
      configurable: true,
      writable: true,
    });
    vi.mocked(replaceMediaFile).mockReset();
    vi.mocked(replaceMediaFile).mockResolvedValue(undefined);
  });
  afterEach(cleanup);

  it("previews the picked replacement locally and drops it on close", async () => {
    const user = userEvent.setup();
    const { rerender } = render(renderModal());

    await user.upload(
      screen.getByLabelText("Berkas Baru"),
      new File(["x"], "pengganti.png", { type: "image/png" }),
    );

    expect(thumbnail()).toHaveAttribute("src", "blob:pengganti.png");
    expect(createObjectURL).toHaveBeenCalledTimes(1);

    await user.click(screen.getByRole("button", { name: "Batal" }));

    expect(onClose).toHaveBeenCalledTimes(1);
    expect(revokeObjectURL).toHaveBeenCalledWith("blob:pengganti.png");

    // Reopening must not resurrect the discarded preview.
    rerender(renderModal());
    expect(thumbnail()).toBeNull();
  });

  it("does not mint a preview URL for a non-image replacement", async () => {
    const user = userEvent.setup();
    render(renderModal());

    await user.upload(
      screen.getByLabelText("Berkas Baru"),
      new File(["x"], "dokumen.pdf", { type: "application/pdf" }),
    );

    expect(thumbnail()).toBeNull();
    expect(createObjectURL).not.toHaveBeenCalled();
  });

  it("revokes the previous preview when another file is picked", async () => {
    const user = userEvent.setup();
    render(renderModal());

    const input = screen.getByLabelText("Berkas Baru");
    await user.upload(input, new File(["x"], "satu.png", { type: "image/png" }));
    await user.upload(input, new File(["x"], "dua.png", { type: "image/png" }));

    expect(thumbnail()).toHaveAttribute("src", "blob:dua.png");
    expect(revokeObjectURL).toHaveBeenCalledWith("blob:satu.png");
  });

  it("locks the picker while replacing and clears the pending state on success", async () => {
    const pending = deferredReplace();
    vi.mocked(replaceMediaFile).mockReturnValue(pending.promise);

    const user = userEvent.setup();
    const { rerender } = render(renderModal());

    await user.upload(
      screen.getByLabelText("Berkas Baru"),
      new File(["x"], "pengganti.png", { type: "image/png" }),
    );
    expect(screen.getByLabelText("Berkas Baru")).toBeEnabled();

    await user.click(screen.getByRole("button", { name: "Ganti" }));
    await waitFor(() => expect(replaceMediaFile).toHaveBeenCalledTimes(1));

    // A second pick while the request is in flight would strand the dialog.
    expect(screen.getByLabelText("Berkas Baru")).toBeDisabled();

    await act(async () => {
      pending.resolve(undefined);
    });

    expect(onUpdate).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledTimes(1);

    // Reopening starts idle: nothing is left waiting on the finished request.
    rerender(renderModal(false));
    rerender(renderModal(true));
    expect(screen.getByLabelText("Berkas Baru")).toBeEnabled();
    expect(screen.getByRole("button", { name: "Ganti" })).toBeInTheDocument();
  });

  it("does not strand the dialog when a pick still lands mid-replace", async () => {
    const pending = deferredReplace();
    vi.mocked(replaceMediaFile).mockReturnValue(pending.promise);

    const user = userEvent.setup();
    render(renderModal());

    const picker = screen.getByLabelText("Berkas Baru");
    await user.upload(picker, new File(["x"], "satu.png", { type: "image/png" }));
    await user.click(screen.getByRole("button", { name: "Ganti" }));
    await waitFor(() => expect(replaceMediaFile).toHaveBeenCalledTimes(1));

    // The picker is locked, but a pick can still arrive programmatically: the
    // abandoned request must not leave the dialog stuck in the replacing state.
    fireEvent.change(picker, {
      target: { files: [new File(["x"], "dua.png", { type: "image/png" })] },
    });

    await act(async () => {
      pending.resolve(undefined);
    });

    expect(screen.getByRole("button", { name: "Ganti" })).toBeInTheDocument();
    expect(screen.getByLabelText("Berkas Baru")).toBeEnabled();
    // The superseded swap still happened on the server.
    expect(onUpdate).toHaveBeenCalledTimes(1);
    expect(onClose).not.toHaveBeenCalled();
  });

  it("does not let a stale replace close a dialog that was reopened", async () => {
    const pending = deferredReplace();
    vi.mocked(replaceMediaFile).mockReturnValue(pending.promise);

    const user = userEvent.setup();
    const { rerender } = render(renderModal());

    await user.upload(
      screen.getByLabelText("Berkas Baru"),
      new File(["x"], "baru.png", { type: "image/png" }),
    );
    await user.click(screen.getByRole("button", { name: "Ganti" }));
    await waitFor(() => expect(replaceMediaFile).toHaveBeenCalledTimes(1));

    // Batal is disabled while the request is in flight, so the user dismisses
    // the dialog with Esc — the parent then honors the close.
    await user.keyboard("{Escape}");
    expect(onClose).toHaveBeenCalledTimes(1);

    rerender(renderModal(false));
    rerender(renderModal(true));

    await act(async () => {
      pending.resolve(undefined);
    });

    expect(onClose).toHaveBeenCalledTimes(1);
    // The server mutation did happen, so the list still refreshes.
    expect(onUpdate).toHaveBeenCalledTimes(1);
    // The reopened dialog must not be left stuck in the replacing state.
    expect(screen.getByRole("button", { name: "Ganti" })).toBeInTheDocument();
  });

  it("shows why the replace failed and keeps the dialog usable", async () => {
    vi.mocked(replaceMediaFile).mockRejectedValueOnce(new Error("Berkas melebihi 10 MB"));

    const user = userEvent.setup();
    render(renderModal());

    await user.upload(
      screen.getByLabelText("Berkas Baru"),
      new File(["x"], "pengganti.png", { type: "image/png" }),
    );
    await user.click(screen.getByRole("button", { name: "Ganti" }));

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Berkas melebihi 10 MB");
    // A failed swap must not close the dialog or lock it: the operator retries
    // with the same pick.
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Ganti" })).toBeEnabled();
    expect(screen.getByLabelText("Berkas Baru")).toBeEnabled();
  });

  it("clears a failed message when another file is picked", async () => {
    vi.mocked(replaceMediaFile).mockRejectedValueOnce(new Error("Berkas melebihi 10 MB"));

    const user = userEvent.setup();
    render(renderModal());

    await user.upload(
      screen.getByLabelText("Berkas Baru"),
      new File(["x"], "pengganti.png", { type: "image/png" }),
    );
    await user.click(screen.getByRole("button", { name: "Ganti" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Berkas melebihi 10 MB");

    await user.upload(
      screen.getByLabelText("Berkas Baru"),
      new File(["y"], "lain.png", { type: "image/png" }),
    );

    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("reports upload progress and rejects replacements above 100 MiB client-side", async () => {
    const pending = deferredReplace();
    vi.mocked(replaceMediaFile).mockReturnValueOnce(pending.promise);

    const user = userEvent.setup();
    render(renderModal());

    const input = screen.getByLabelText("Berkas Baru");
    const huge = new File(["x"], "huge.mp4", { type: "video/mp4" });
    Object.defineProperty(huge, "size", { value: 100 * 1024 * 1024 + 1 });

    await user.upload(input, huge);
    await user.click(screen.getByRole("button", { name: "Ganti" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("100 MB");
    expect(replaceMediaFile).not.toHaveBeenCalled();

    const valid = new File(["x"], "ok.png", { type: "image/png" });
    await user.upload(input, valid);
    await user.click(screen.getByRole("button", { name: "Ganti" }));
    await waitFor(() => expect(replaceMediaFile).toHaveBeenCalledTimes(1));

    const onProgress = vi.mocked(replaceMediaFile).mock.calls[0]?.[3]?.onProgress;
    expect(onProgress).toBeTypeOf("function");
    await act(async () => {
      onProgress?.(64);
    });
    expect(document.querySelector('[role="progressbar"]')).toHaveAttribute("aria-valuenow", "64");

    await act(async () => {
      pending.resolve(undefined);
    });
  });
});
