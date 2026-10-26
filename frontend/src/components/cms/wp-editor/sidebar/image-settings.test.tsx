import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { ImageSettings } from "./image-settings";

import type { WpBlockCanvasHandle } from "../wp-block-canvas";
import type { WpSelectedBlock } from "../wp-editor-state";
import type { RefObject } from "react";

const imageA: WpSelectedBlock = {
  id: "img-a",
  type: "image",
  label: "Image",
  pos: 3,
  attrs: {
    src: "/storage/posts/editor/photo-a.jpg",
    alt: "Foto kegiatan",
    title: "Judul A",
    width: "300",
    caption: "Keterangan A",
    href: "https://example.test/a",
    target: "_blank",
  },
};

const imageB: WpSelectedBlock = {
  id: "img-b",
  type: "image",
  label: "Image",
  pos: 8,
  attrs: {
    src: "/storage/posts/editor/photo-b.jpg",
    alt: "Foto arsip",
    title: "Judul B",
    width: "1024",
    caption: "Keterangan B",
    href: "https://example.test/b",
  },
};

function renderSidebar(block: WpSelectedBlock) {
  const updateImage = vi.fn();
  const canvasRef = {
    current: { updateImage } as unknown as WpBlockCanvasHandle,
  } as RefObject<WpBlockCanvasHandle | null>;
  const view = render(
    <ImageSettings block={block} canvasRef={canvasRef} onReplaceImage={vi.fn()} />,
  );
  return { updateImage, ...view };
}

// Editable controls in DOM order (no label association): alt, title,
// caption (textarea), width, height, href.
function textboxes(): HTMLInputElement[] {
  return screen.getAllByRole("textbox") as HTMLInputElement[];
}

afterEach(cleanup);

describe("ImageSettings form", () => {
  it("initializes editable fields from the selected image block attrs", () => {
    renderSidebar(imageA);

    const [alt, title, caption, width, , href] = textboxes();
    expect(alt).toHaveValue("Foto kegiatan");
    expect(title).toHaveValue("Judul A");
    expect(caption).toHaveValue("Keterangan A");
    expect(width).toHaveValue("300");
    expect(href).toHaveValue("https://example.test/a");

    expect(screen.getByRole("checkbox")).toBeChecked();
    expect(screen.getByRole("img")).toHaveAttribute("src", "/storage/posts/editor/photo-a.jpg");
    expect(screen.getByRole("img")).toHaveAttribute("alt", "Foto kegiatan");
  });

  it("applies empty defaults for attrs the block does not define", () => {
    renderSidebar({ id: "img-min", type: "image", label: "Image", pos: 1, attrs: { src: "/storage/min.jpg", alt: "Minimal" } });

    const [alt, , , width, height, href] = textboxes();
    expect(alt).toHaveValue("Minimal");
    expect(width).toHaveValue("");
    expect(height).toHaveValue("");
    expect(href).toHaveValue("");
    expect(screen.getByRole("checkbox")).not.toBeChecked();
  });

  it("writes typed edits through the canvas handle merged with the current source attrs", async () => {
    const user = userEvent.setup();
    const { updateImage } = renderSidebar(imageA);

    await user.type(textboxes()[0]!, " baru");
    await user.click(screen.getByRole("button", { name: /medium/i }));

    const payload = updateImage.mock.lastCall?.[0] as Record<string, unknown>;
    expect(payload).toMatchObject({
      alt: "Foto kegiatan baru",
      title: "Judul A",
      width: "300",
      height: undefined,
      class: "alignnone",
    });
  });

  it("preserves typing when the parent re-emits a selection of the same image", async () => {
    const user = userEvent.setup();
    const { rerender } = renderSidebar(imageA);

    await user.type(textboxes()[0]!, " tetap");

    // Editor round-trips re-create the selection object for the SAME image:
    // same src, same attrs, new identity.
    rerender(
      <ImageSettings
        block={{ ...imageA, pos: 4 }}
        canvasRef={{ current: null }}
        onReplaceImage={vi.fn()}
      />,
    );

    expect(textboxes()[0]).toHaveValue("Foto kegiatan tetap");
    expect(screen.getByRole("img")).toHaveAttribute("src", "/storage/posts/editor/photo-a.jpg");
  });

  it("resets editable fields when the selected image source changes", () => {
    const { rerender } = renderSidebar(imageA);

    rerender(
      <ImageSettings
        block={imageB}
        canvasRef={{ current: null }}
        onReplaceImage={vi.fn()}
      />,
    );

    const [alt, title, caption, width, , href] = textboxes();
    expect(alt).toHaveValue("Foto arsip");
    expect(title).toHaveValue("Judul B");
    expect(caption).toHaveValue("Keterangan B");
    expect(width).toHaveValue("1024");
    expect(href).toHaveValue("https://example.test/b");
    expect(screen.getByRole("img")).toHaveAttribute("src", "/storage/posts/editor/photo-b.jpg");
  });

  it("targets edits at the newly selected image after a source change", async () => {
    const user = userEvent.setup();
    const updateImage = vi.fn();
    const canvasRef = {
      current: { updateImage } as unknown as WpBlockCanvasHandle,
    } as RefObject<WpBlockCanvasHandle | null>;
    const { rerender } = render(
      <ImageSettings block={imageA} canvasRef={canvasRef} onReplaceImage={vi.fn()} />,
    );

    rerender(<ImageSettings block={imageB} canvasRef={canvasRef} onReplaceImage={vi.fn()} />);
    await user.type(textboxes()[0]!, " revisi");

    const payload = updateImage.mock.lastCall?.[0] as Record<string, unknown>;
    expect(payload).toMatchObject({
      alt: "Foto arsip revisi",
      title: "Judul B",
      href: "https://example.test/b",
    });
  });
});
