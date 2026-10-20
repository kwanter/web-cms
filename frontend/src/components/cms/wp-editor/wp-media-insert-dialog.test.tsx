import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/cms-admin-client", async () => {
  const actual = await vi.importActual<typeof import("@/lib/cms-admin-client")>(
    "@/lib/cms-admin-client",
  );
  return {
    ...actual,
    adminUploadImage: vi.fn(),
  };
});

import { adminUploadImage } from "@/lib/cms-admin-client";

import { WpMediaInsertDialog } from "./wp-media-insert-dialog";

function uploadInput(): HTMLInputElement {
  const dialog = screen.getByRole("dialog");
  const input = dialog.querySelector('input[type="file"]');
  if (!input) throw new Error("upload input not found");
  return input as HTMLInputElement;
}

function localImage(name: string) {
  return new File(["image-bytes"], name, { type: "image/png" });
}

describe("WpMediaInsertDialog local preview lifetime", () => {
  let createObjectURL: ReturnType<typeof vi.fn>;
  let revokeObjectURL: ReturnType<typeof vi.fn>;
  let minted = 0;

  beforeEach(() => {
    minted = 0;
    createObjectURL = vi.fn(() => {
      minted += 1;
      return `blob:upload-${minted}`;
    });
    revokeObjectURL = vi.fn();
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
    vi.mocked(adminUploadImage).mockReset();
  });
  afterEach(cleanup);

  it("previews the picked file locally while the upload is still in flight", async () => {
    let resolveUpload: ((value: unknown) => void) | undefined;
    vi.mocked(adminUploadImage).mockImplementation(
      () => new Promise((resolve) => { resolveUpload = resolve; }) as never,
    );

    const onInsert = vi.fn();
    const onOpenChange = vi.fn();
    const user = userEvent.setup();
    render(
      <WpMediaInsertDialog
        open
        onOpenChange={onOpenChange}
        onInsert={onInsert}
      />,
    );

    const file = localImage("foto.png");
    await user.upload(uploadInput(), file);

    // Upload timing is unchanged: the request starts on selection…
    expect(adminUploadImage).toHaveBeenCalledWith(file);
    // …but the editor shows the picked bytes immediately.
    expect(await screen.findByAltText("Pratinjau gambar")).toHaveAttribute(
      "src",
      "blob:upload-1",
    );
    expect(onInsert).not.toHaveBeenCalled();

    await act(async () => {
      resolveUpload?.({ data: { url: "/storage/foto.png" } });
    });
  });

  it("revokes the previous local preview when another file replaces it", async () => {
    vi.mocked(adminUploadImage).mockImplementation(
      () => new Promise(() => {}) as never,
    );

    const user = userEvent.setup();
    render(
      <WpMediaInsertDialog open onOpenChange={vi.fn()} onInsert={vi.fn()} />,
    );

    const input = uploadInput();
    await user.upload(input, localImage("first.png"));
    await user.upload(input, localImage("second.png"));

    expect(revokeObjectURL).toHaveBeenCalledWith("blob:upload-1");
    expect(screen.getByAltText("Pratinjau gambar")).toHaveAttribute(
      "src",
      "blob:upload-2",
    );
  });

  it("ignores an upload that resolves after the dialog was cancelled", async () => {
    let resolveUpload: ((value: unknown) => void) | undefined;
    vi.mocked(adminUploadImage).mockImplementation(
      () => new Promise((resolve) => { resolveUpload = resolve; }) as never,
    );

    const onInsert = vi.fn();
    const onOpenChange = vi.fn();
    const user = userEvent.setup();
    render(
      <WpMediaInsertDialog
        open
        onOpenChange={onOpenChange}
        onInsert={onInsert}
      />,
    );

    await user.upload(uploadInput(), localImage("foto.png"));
    await user.click(screen.getByRole("button", { name: "Cancel" }));

    expect(onOpenChange).toHaveBeenCalledWith(false);
    expect(revokeObjectURL).toHaveBeenCalledWith("blob:upload-1");

    await act(async () => {
      resolveUpload?.({ data: { url: "/storage/foto.png" } });
    });

    expect(onInsert).not.toHaveBeenCalled();
    expect(onOpenChange).toHaveBeenCalledTimes(1);
  });

  it("still inserts the server URL once the upload resolves", async () => {
    vi.mocked(adminUploadImage).mockResolvedValue({
      data: { url: "/storage/foto.png" },
    } as never);

    const onInsert = vi.fn();
    const onOpenChange = vi.fn();
    const user = userEvent.setup();
    render(
      <WpMediaInsertDialog
        open
        onOpenChange={onOpenChange}
        onInsert={onInsert}
      />,
    );

    await user.upload(uploadInput(), localImage("foto.png"));

    await waitFor(() =>
      expect(onInsert).toHaveBeenCalledWith(
        expect.objectContaining({
          src: expect.stringContaining("/storage/foto.png"),
          alt: "foto.png",
        }),
      ),
    );
    expect(String(vi.mocked(onInsert).mock.calls[0][0].src)).not.toContain("blob:");
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });
});
