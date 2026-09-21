import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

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
