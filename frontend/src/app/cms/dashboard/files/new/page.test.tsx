import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { StrictMode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/cms-admin-client", async () => {
  const actual = await vi.importActual<typeof import("@/lib/cms-admin-client")>(
    "@/lib/cms-admin-client",
  );
  return {
    ...actual,
    uploadMediaFile: vi.fn(),
  };
});

import { uploadMediaFile } from "@/lib/cms-admin-client";

import NewFilePage from "./page";

const createObjectURL = vi.fn((source: Blob) => `blob:${(source as File).name}`);
const revokeObjectURL = vi.fn();

const png = new File(["x"], "foto.png", { type: "image/png" });
const secondPng = new File(["x"], "foto-dua.png", { type: "image/png" });
const pdf = new File(["x"], "surat.pdf", { type: "application/pdf" });

const uploadedFile: Awaited<ReturnType<typeof uploadMediaFile>> = {
  id: 1, filename: "foto.png", original_name: "foto.png", mime_type: "image/png",
  size: 1, disk: "public", path: "media/foto.png", url: "/storage/media/foto.png",
  is_favorite: false, uploaded_by: null,
  created_at: "2026-10-19T00:00:00Z", updated_at: "2026-10-19T00:00:00Z",
};

function deferredUpload() {
  let resolve!: (value: typeof uploadedFile) => void;
  let reject!: (reason: Error) => void;
  const promise = new Promise<typeof uploadedFile>((onResolve, onReject) => {
    resolve = onResolve;
    reject = onReject;
  });
  return { promise, resolve, reject };
}

function picker(container: HTMLElement) {
  return container.querySelector<HTMLInputElement>("#file-input") as HTMLInputElement;
}

const mintedNames = () => createObjectURL.mock.calls.map(([source]) => (source as File).name);
const revokedUrls = () => revokeObjectURL.mock.calls.map(([url]) => url);

describe("NewFilePage local previews", () => {
  beforeEach(() => {
    createObjectURL.mockClear();
    revokeObjectURL.mockClear();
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
    vi.mocked(uploadMediaFile).mockReset();
    vi.mocked(uploadMediaFile).mockResolvedValue(
      undefined as unknown as Awaited<ReturnType<typeof uploadMediaFile>>,
    );
  });
  afterEach(cleanup);

  it("shows a local thumbnail for image picks only", async () => {
    const user = userEvent.setup();
    const { container } = render(<NewFilePage />);

    await user.upload(picker(container), [png, pdf]);

    const thumbnails = container.querySelectorAll("img");
    expect(thumbnails).toHaveLength(1);
    expect(thumbnails[0]).toHaveAttribute("src", "blob:foto.png");
    // Non-image picks must not mint an object URL at all.
    expect(createObjectURL).toHaveBeenCalledTimes(1);
    expect(revokeObjectURL).not.toHaveBeenCalled();
  });

  it("revokes the local preview when a picked file is removed", async () => {
    const user = userEvent.setup();
    const { container } = render(<NewFilePage />);

    await user.upload(picker(container), [png]);
    await user.click(screen.getByRole("button", { name: "Hapus berkas" }));

    expect(revokeObjectURL).toHaveBeenCalledWith("blob:foto.png");
    expect(container.querySelectorAll("img")).toHaveLength(0);
  });

  it("revokes previews of the finished files it clears", async () => {
    const user = userEvent.setup();
    const { container } = render(<NewFilePage />);

    await user.upload(picker(container), [png]);
    await user.click(await screen.findByRole("button", { name: "Unggah Semua" }));
    await screen.findByText("Selesai");

    await user.click(screen.getByRole("button", { name: "Bersihkan" }));

    expect(revokeObjectURL).toHaveBeenCalledWith("blob:foto.png");
    expect(container.querySelectorAll("img")).toHaveLength(0);
  });

  it("revokes live previews on unmount", async () => {
    const user = userEvent.setup();
    const { container, unmount } = render(<NewFilePage />);

    await user.upload(picker(container), [png]);
    expect(revokeObjectURL).not.toHaveBeenCalled();

    unmount();

    expect(revokeObjectURL).toHaveBeenCalledWith("blob:foto.png");
  });

  it("mints exactly one preview URL per picked image under StrictMode", async () => {
    const user = userEvent.setup();
    const { container, unmount } = render(
      <StrictMode>
        <NewFilePage />
      </StrictMode>,
    );

    await user.upload(picker(container), [png, secondPng, pdf]);

    // StrictMode re-invokes state updaters, so minting inside one would double up.
    expect(mintedNames()).toEqual(["foto.png", "foto-dua.png"]);
    expect(container.querySelectorAll("img")).toHaveLength(2);

    await user.click(screen.getAllByRole("button", { name: "Hapus berkas" })[0]);
    expect(revokedUrls()).toEqual(["blob:foto.png"]);

    unmount();

    expect(revokedUrls()).toEqual(["blob:foto.png", "blob:foto-dua.png"]);
  });

  it("mints exactly one preview URL per dropped image under StrictMode", () => {
    const { container } = render(
      <StrictMode>
        <NewFilePage />
      </StrictMode>,
    );

    const dropzone = picker(container).parentElement as HTMLElement;
    fireEvent.drop(dropzone, { dataTransfer: { files: [png, pdf] } });

    expect(mintedNames()).toEqual(["foto.png"]);
    expect(container.querySelectorAll("img")).toHaveLength(1);
  });

  it.each(["success", "failure"])("does not apply a removed upload's %s to the next row", async (outcome) => {
    const first = deferredUpload();
    const second = deferredUpload();
    vi.mocked(uploadMediaFile).mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise);
    const user = userEvent.setup();
    const { container } = render(<NewFilePage />);
    await user.upload(picker(container), [png, secondPng]);
    await user.click(screen.getByRole("button", { name: "Unggah Semua" }));
    await user.click(screen.getAllByRole("button", { name: "Hapus berkas" })[0]);

    await act(async () => {
      if (outcome === "success") first.resolve(uploadedFile);
      else first.reject(new Error("Upload failed"));
    });
    await waitFor(() => expect(uploadMediaFile).toHaveBeenCalledTimes(2));
    const remaining = screen.getByText(secondPng.name).closest("li");
    if (!remaining) throw new Error("Remaining queue row missing");
    expect(within(remaining).queryByText("Selesai")).not.toBeInTheDocument();
    expect(within(remaining).queryByText("Gagal mengunggah")).not.toBeInTheDocument();
    await act(async () => second.resolve(uploadedFile));
    expect(within(remaining).getByText("Selesai")).toBeInTheDocument();
  });

  it("skips a removed waiting pick even when the same File was selected twice", async () => {
    const first = deferredUpload();
    vi.mocked(uploadMediaFile).mockReturnValueOnce(first.promise);
    const user = userEvent.setup();
    const { container } = render(<NewFilePage />);
    fireEvent.change(picker(container), { target: { files: [png, png] } });
    await user.click(screen.getByRole("button", { name: "Unggah Semua" }));
    await user.click(screen.getAllByRole("button", { name: "Hapus berkas" })[1]);
    await act(async () => first.resolve(uploadedFile));

    await screen.findByRole("button", { name: "Unggah Semua" });
    expect(uploadMediaFile).toHaveBeenCalledTimes(1);
    expect(screen.getAllByText("Selesai")).toHaveLength(1);
  });

  it("updates upload progress and shows specific error message on failure", async () => {
    const deferred = deferredUpload();
    vi.mocked(uploadMediaFile).mockReturnValueOnce(deferred.promise);

    const user = userEvent.setup();
    const { container } = render(<NewFilePage />);
    await user.upload(picker(container), [png]);
    await user.click(screen.getByRole("button", { name: "Unggah Semua" }));

    const progressCallback = vi.mocked(uploadMediaFile).mock.calls[0]?.[1]?.onProgress;
    expect(progressCallback).toBeTypeOf("function");

    await act(async () => {
      progressCallback?.(55);
    });
    expect(screen.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "55");

    await act(async () => {
      deferred.reject(new Error("Ukuran berkas melebihi batas maksimal 100 MB."));
    });
    expect(await screen.findByText("Ukuran berkas melebihi batas maksimal 100 MB.")).toBeInTheDocument();
  });
});
