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

import { WpGalleryInsertDialog } from "./wp-gallery-insert-dialog";

const TWO_IMAGES = [
  { src: "/storage/gallery/one.jpg", alt: "One" },
  { src: "/storage/gallery/two.jpg", alt: "Two" },
];

describe("WpGalleryInsertDialog edit mode", () => {
  afterEach(cleanup);

  it("prefills images and columns and saves changes through onSave", async () => {
    const user = userEvent.setup();
    const onSave = vi.fn();
    const onInsert = vi.fn();
    render(
      <WpGalleryInsertDialog
        open
        onOpenChange={vi.fn()}
        onInsert={onInsert}
        onSave={onSave}
        initial={{ images: TWO_IMAGES, columns: "2" }}
      />,
    );

    expect(screen.getByRole("dialog")).toHaveTextContent("Edit gallery");
    expect(screen.getAllByRole("button", { name: /hapus gambar/i })).toHaveLength(2);
    expect(screen.getByRole("combobox")).toHaveTextContent("2 columns");

    await user.click(screen.getByRole("button", { name: /simpan perubahan/i }));

    expect(onInsert).not.toHaveBeenCalled();
    expect(onSave).toHaveBeenCalledWith({ images: TWO_IMAGES, columns: "2" });
  });

  it("keeps insert mode untouched when no initial gallery is given", () => {
    const onSave = vi.fn();
    const onInsert = vi.fn();
    render(<WpGalleryInsertDialog open onOpenChange={vi.fn()} onInsert={onInsert} onSave={onSave} />);

    expect(screen.getByRole("dialog")).toHaveTextContent("Insert gallery");
    expect(screen.queryAllByRole("button", { name: /hapus gambar/i })).toHaveLength(0);
    expect(screen.queryByRole("button", { name: /simpan perubahan/i })).toBeNull();
    expect(onInsert).not.toHaveBeenCalled();
    expect(onSave).not.toHaveBeenCalled();
  });
});

function uploadInput(): HTMLInputElement {
  const dialog = screen.getByRole("dialog");
  const input = dialog.querySelector('input[type="file"]');
  if (!input) throw new Error("upload input not found");
  return input as HTMLInputElement;
}

function localImage(name: string) {
  return new File(["image-bytes"], name, { type: "image/png" });
}

describe("WpGalleryInsertDialog local preview lifetime", () => {
  let createObjectURL: ReturnType<typeof vi.fn>;
  let revokeObjectURL: ReturnType<typeof vi.fn>;
  let minted = 0;

  beforeEach(() => {
    minted = 0;
    createObjectURL = vi.fn(() => {
      minted += 1;
      return `blob:gallery-${minted}`;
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

  it("releases previews on parent-driven close and ignores uploads from the closed session", async () => {
    let resolveUpload!: (value: unknown) => void;
    vi.mocked(adminUploadImage).mockImplementationOnce(
      () => new Promise((resolve) => { resolveUpload = resolve; }) as never,
    );
    const props = { onOpenChange: vi.fn(), onInsert: vi.fn() };
    const user = userEvent.setup();
    const { rerender } = render(<WpGalleryInsertDialog {...props} open />);
    await user.upload(uploadInput(), localImage("old.png"));

    rerender(<WpGalleryInsertDialog {...props} open={false} />);
    expect(revokeObjectURL).toHaveBeenCalledWith("blob:gallery-1");
    rerender(<WpGalleryInsertDialog {...props} open />);
    await act(async () => resolveUpload({ data: { url: "/storage/old.png" } }));
    expect(screen.queryByAltText("old.png")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Insert gallery" })).toBeDisabled();
  });

  it("previews every picked file immediately while the uploads are pending", async () => {
    vi.mocked(adminUploadImage).mockImplementation(
      () => new Promise(() => {}) as never,
    );

    const user = userEvent.setup();
    render(
      <WpGalleryInsertDialog open onOpenChange={vi.fn()} onInsert={vi.fn()} />,
    );

    await user.upload(uploadInput(), [localImage("a.png"), localImage("b.png")]);

    expect(screen.getByAltText("a.png")).toHaveAttribute("src", "blob:gallery-1");
    expect(screen.getByAltText("b.png")).toHaveAttribute("src", "blob:gallery-2");
    expect(
      screen.getByRole("button", { name: "Insert gallery" }),
    ).toBeDisabled();
  });

  it("swaps each local preview for the server src and revokes the blob once uploaded", async () => {
    vi.mocked(adminUploadImage).mockImplementation(async (file: File) => ({
      data: { url: `/storage/${file.name}` },
    }) as never);

    const user = userEvent.setup();
    render(
      <WpGalleryInsertDialog open onOpenChange={vi.fn()} onInsert={vi.fn()} />,
    );

    await user.upload(uploadInput(), [localImage("a.png"), localImage("b.png")]);

    await waitFor(() =>
      expect(screen.getByAltText("a.png")).toHaveAttribute(
        "src",
        expect.stringContaining("/storage/a.png"),
      ),
    );
    expect(screen.getByAltText("b.png")).toHaveAttribute(
      "src",
      expect.stringContaining("/storage/b.png"),
    );
    expect(revokeObjectURL).toHaveBeenCalledWith("blob:gallery-1");
    expect(revokeObjectURL).toHaveBeenCalledWith("blob:gallery-2");
  });

  it("inserts only server URLs, never a local preview URL", async () => {
    vi.mocked(adminUploadImage).mockImplementation(async (file: File) => ({
      data: { url: `/storage/${file.name}` },
    }) as never);

    const onInsert = vi.fn();
    const user = userEvent.setup();
    render(
      <WpGalleryInsertDialog open onOpenChange={vi.fn()} onInsert={onInsert} />,
    );

    await user.upload(uploadInput(), [localImage("a.png")]);
    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: "Insert gallery" }),
      ).toBeEnabled(),
    );
    await user.click(screen.getByRole("button", { name: "Insert gallery" }));

    expect(onInsert).toHaveBeenCalledTimes(1);
    const html = vi.mocked(onInsert).mock.calls[0][0] as string;
    expect(html).toContain("/storage/a.png");
    expect(html).not.toContain("blob:");
  });

  it("discards pending previews on cancel, revokes them, and ignores late resolutions", async () => {
    const resolvers: Array<(value: unknown) => void> = [];
    vi.mocked(adminUploadImage).mockImplementation(
      () => new Promise((resolve) => { resolvers.push(resolve); }) as never,
    );

    const onInsert = vi.fn();
    const onOpenChange = vi.fn();
    const user = userEvent.setup();
    const { rerender } = render(
      <WpGalleryInsertDialog
        open
        onOpenChange={onOpenChange}
        onInsert={onInsert}
      />,
    );

    await user.upload(uploadInput(), [localImage("a.png"), localImage("b.png")]);
    await user.click(screen.getByRole("button", { name: "Cancel" }));

    expect(revokeObjectURL).toHaveBeenCalledWith("blob:gallery-1");
    expect(revokeObjectURL).toHaveBeenCalledWith("blob:gallery-2");

    await act(async () => {
      resolvers.forEach((resolve) => resolve({ data: { url: "/storage/late.png" } }));
    });

    // A late upload must not repopulate the gallery on reopen.
    rerender(
      <WpGalleryInsertDialog
        open={false}
        onOpenChange={onOpenChange}
        onInsert={onInsert}
      />,
    );
    rerender(
      <WpGalleryInsertDialog
        open
        onOpenChange={onOpenChange}
        onInsert={onInsert}
      />,
    );

    expect(screen.queryByAltText("a.png")).not.toBeInTheDocument();
    expect(screen.queryByAltText("b.png")).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Insert gallery" }),
    ).toBeDisabled();
    expect(onInsert).not.toHaveBeenCalled();
  });
});
