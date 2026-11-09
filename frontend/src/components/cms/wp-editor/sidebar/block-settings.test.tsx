import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { pdfEmbedToOverride } from "@/lib/attachment";

import { BlockSettings } from "./block-settings";

import type { WpBlockCanvasHandle } from "../wp-block-canvas";
import type { WpSelectedBlock } from "../wp-editor-state";
import type { RefObject } from "react";

const paragraphBlock: WpSelectedBlock = { id: "b1", type: "paragraph", label: "Paragraph", pos: 10 };

const imageBlock: WpSelectedBlock = {
  id: "img1",
  type: "image",
  label: "Image",
  pos: 3,
  attrs: { src: "/storage/posts/editor/photo.jpg", alt: "photo" },
};

function renderSidebar(canvas: Partial<WpBlockCanvasHandle>, block: WpSelectedBlock | null) {
  const canvasRef = { current: canvas as WpBlockCanvasHandle } as RefObject<WpBlockCanvasHandle | null>;
  return render(<BlockSettings block={block} canvasRef={canvasRef} onReplaceImage={vi.fn()} />);
}

afterEach(cleanup);

describe("BlockSettings move actions", () => {
  it("calls moveBlock up/down with the selected block position", async () => {
    const user = userEvent.setup();
    const moveBlock = vi.fn(() => true);
    renderSidebar({ moveBlock }, paragraphBlock);

    await user.click(screen.getByRole("button", { name: /move up/i }));
    expect(moveBlock).toHaveBeenCalledWith("up", 10);

    await user.click(screen.getByRole("button", { name: /move down/i }));
    expect(moveBlock).toHaveBeenCalledWith("down", 10);
  });

  it("hides move actions when no block is selected", () => {
    renderSidebar({ moveBlock: vi.fn(() => true) }, null);

    expect(screen.queryByRole("button", { name: /move up/i })).toBeNull();
    expect(screen.queryByRole("button", { name: /move down/i })).toBeNull();
  });

  it("exposes move actions for image blocks too", async () => {
    const user = userEvent.setup();
    const moveBlock = vi.fn(() => true);
    renderSidebar({ moveBlock }, imageBlock);

    await user.click(screen.getByRole("button", { name: /move up/i }));
    expect(moveBlock).toHaveBeenCalledWith("up", 3);

    await user.click(screen.getByRole("button", { name: /move down/i }));
    expect(moveBlock).toHaveBeenCalledWith("down", 3);
  });
});

describe("BlockSettings pdf viewer override (spec-feature-pdf-viewer-toggle §3.3 REQ-009)", () => {
  const pdfAttachmentBlock: WpSelectedBlock = {
    id: "att1",
    type: "wpAttachment",
    label: "Attachment: sop.pdf",
    pos: 4,
    attrs: { fileName: "sop.pdf", fileMime: "application/pdf" },
  };

  const docxAttachmentBlock: WpSelectedBlock = {
    id: "att2",
    type: "wpAttachment",
    label: "Attachment: standar.docx",
    pos: 6,
    attrs: { fileName: "standar.docx", fileMime: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" },
  };

  it.each([
    [undefined, "inherit"],
    ["1", "viewer"],
    ["0", "card"],
  ])("maps stored override %j to %s", (value, expected) => {
    expect(pdfEmbedToOverride(value)).toBe(expected);
  });

  it("offers the tri-state override for pdf attachment blocks, defaulting to inherit", () => {
    renderSidebar({}, pdfAttachmentBlock);

    const select = screen.getByLabelText(/pdf viewer/i) as HTMLSelectElement;
    expect(select.value).toBe("inherit");
  });

  it("uses the English PDF override labels from REQ-009", () => {
    renderSidebar({}, pdfAttachmentBlock);

    const select = screen.getByLabelText(/pdf viewer/i) as HTMLSelectElement;
    expect(Array.from(select.options, (option) => option.textContent)).toEqual([
      "Inherit",
      "Always viewer",
      "Always card",
    ]);
  });

  it("reflects stored data-pdf-embed values as viewer/card", () => {
    const viewer = renderSidebar({}, { ...pdfAttachmentBlock, attrs: { ...pdfAttachmentBlock.attrs, pdfEmbed: "1" } });
    expect((screen.getByLabelText(/pdf viewer/i) as HTMLSelectElement).value).toBe("viewer");
    viewer.unmount();

    renderSidebar({}, { ...pdfAttachmentBlock, attrs: { ...pdfAttachmentBlock.attrs, pdfEmbed: "0" } });
    expect((screen.getByLabelText(/pdf viewer/i) as HTMLSelectElement).value).toBe("card");
  });

  it("writes the chosen override through the canvas handle", async () => {
    const user = userEvent.setup();
    const setPdfEmbedOverride = vi.fn();
    renderSidebar({ setPdfEmbedOverride }, pdfAttachmentBlock);

    await user.selectOptions(screen.getByLabelText(/pdf viewer/i), "card");
    expect(setPdfEmbedOverride).toHaveBeenCalledWith(4, "card");

    await user.selectOptions(screen.getByLabelText(/pdf viewer/i), "viewer");
    expect(setPdfEmbedOverride).toHaveBeenCalledWith(4, "viewer");

    await user.selectOptions(screen.getByLabelText(/pdf viewer/i), "inherit");
    expect(setPdfEmbedOverride).toHaveBeenCalledWith(4, "inherit");
  });

  it("hides the override for non-pdf attachment blocks", () => {
    renderSidebar({}, docxAttachmentBlock);

    expect(screen.queryByLabelText(/pdf viewer/i)).toBeNull();
  });
});

describe("BlockSettings heading level", () => {
  const headingBlock: WpSelectedBlock = { id: "h4", type: "heading", label: "Heading: Judul", pos: 2, level: 4 };

  it("offers every heading level from H2 to H6", () => {
    renderSidebar({}, headingBlock);

    const select = screen.getByLabelText("Heading level") as HTMLSelectElement;
    expect(Array.from(select.options, (option) => option.textContent)).toEqual([
      "Heading 2",
      "Heading 3",
      "Heading 4",
      "Heading 5",
      "Heading 6",
    ]);
  });

  it("shows the level of the selected heading block", () => {
    renderSidebar({}, headingBlock);

    expect((screen.getByLabelText("Heading level") as HTMLSelectElement).value).toBe("4");
  });

  it("writes the chosen level through the canvas handle", async () => {
    const user = userEvent.setup();
    const setHeadingLevel = vi.fn();
    renderSidebar({ setHeadingLevel }, headingBlock);

    await user.selectOptions(screen.getByLabelText("Heading level"), "5");

    expect(setHeadingLevel).toHaveBeenCalledWith(5);
  });
});
