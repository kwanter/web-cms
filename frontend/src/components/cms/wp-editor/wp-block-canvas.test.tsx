import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { WpBlockCanvas } from "./wp-block-canvas";

import type { WpBlockCanvasHandle } from "./wp-block-canvas";

let getClientRectsSpy: ReturnType<typeof vi.spyOn> | undefined;

beforeEach(() => {
  getClientRectsSpy = vi.spyOn(Element.prototype, "getClientRects").mockReturnValue([] as unknown as DOMRectList);
  Object.defineProperty(Text.prototype, "getClientRects", { configurable: true, value: () => [] });
  Object.defineProperty(Text.prototype, "getBoundingClientRect", { configurable: true, value: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) });
  Object.defineProperty(Range.prototype, "getClientRects", { configurable: true, value: () => [] });
  Object.defineProperty(Range.prototype, "getBoundingClientRect", { configurable: true, value: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) });
});

afterEach(() => {
  cleanup();
  getClientRectsSpy?.mockRestore();
  getClientRectsSpy = undefined;
  Reflect.deleteProperty(Text.prototype, "getClientRects");
  Reflect.deleteProperty(Text.prototype, "getBoundingClientRect");
  Reflect.deleteProperty(Range.prototype, "getClientRects");
  Reflect.deleteProperty(Range.prototype, "getBoundingClientRect");
});

describe("WpBlockCanvas attachment insertion", () => {
  it("serializes an attachment through the actual canvas extension set", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<WpBlockCanvas value="<p>before</p>" onChange={onChange} />);

    await user.click(await screen.findByRole("button", { name: "Sisipkan file" }));
    await user.click(screen.getByRole("tab", { name: /url/i }));
    await user.type(screen.getByLabelText(/url berkas/i), "/storage/attachments/report.pdf");
    await user.type(screen.getByLabelText(/nama berkas/i), "report.pdf");
    await user.click(screen.getByRole("button", { name: /sisipkan/i }));

    await waitFor(() => expect(onChange).toHaveBeenCalledWith(expect.stringContaining('class="wp-attachment"')));
    expect(onChange).toHaveBeenLastCalledWith(expect.stringContaining('href="/storage/attachments/report.pdf"'));
  });
});

describe("WpBlockCanvas tabs block (spec-feature-editor-tabs-block)", () => {
  it.each(["post", "page"] as const)(
    "inserts a panels-only tabs group in the %s editor (REQ-002, REQ-006, AC-001)",
    async (postType) => {
      const onChange = vi.fn();
      const ref = { current: null as WpBlockCanvasHandle | null };
      render(
        <WpBlockCanvas value="<p>before</p>" onChange={onChange} postType={postType} ref={ref} />,
      );
      await waitFor(() => expect(ref.current).not.toBeNull());

      ref.current!.insertTabsBlock();

      await waitFor(() =>
        expect(onChange).toHaveBeenLastCalledWith(expect.stringContaining('class="wp-tabs" data-tabs')),
      );
      const html = onChange.mock.lastCall?.[0] as string;
      expect(html).toContain('data-title="Tab 1"');
      expect(html).toContain('data-title="Tab 2"');
      expect(html).not.toContain("wp-tabs__tablist");
      expect(html).not.toContain("<button");

      // NodeView: per-panel title inputs exist for live authoring.
      expect(await screen.findByLabelText("Judul tab 1")).toBeInTheDocument();
      expect(screen.getByLabelText("Judul tab 2")).toBeInTheDocument();
    },
  );
});

describe("WpBlockCanvas pdf embed override (spec-feature-pdf-viewer-toggle §3.3 REQ-009)", () => {
  const ATTACHMENT_MARKUP =
    '<div class="wp-attachment" data-file-mime="application/pdf" data-file-name="sop.pdf"><a href="/storage/attachments/sop.pdf">sop.pdf</a></div>';

  it("writes and clears the data-pdf-embed override through the canvas handle", async () => {
    const onChange = vi.fn();
    const ref = { current: null as WpBlockCanvasHandle | null };
    render(<WpBlockCanvas value={ATTACHMENT_MARKUP} onChange={onChange} ref={ref} />);
    await waitFor(() => expect(ref.current).not.toBeNull());

    ref.current!.setPdfEmbedOverride(0, "card");
    await waitFor(() => expect(onChange).toHaveBeenLastCalledWith(expect.stringContaining('data-pdf-embed="0"')));

    ref.current!.setPdfEmbedOverride(0, "viewer");
    await waitFor(() => expect(onChange).toHaveBeenLastCalledWith(expect.stringContaining('data-pdf-embed="1"')));

    ref.current!.setPdfEmbedOverride(0, "inherit");
    await waitFor(() => {
      const last = onChange.mock.lastCall?.[0] as string;
      expect(last).toContain('class="wp-attachment"');
      expect(last).not.toContain("data-pdf-embed");
    });
  });
});

describe("WpBlockCanvas image style metadata (canvas parity with published pages)", () => {
  it("re-renders the stored data-* crop metadata as an inline style", async () => {
    const onChange = vi.fn();
    render(
      <WpBlockCanvas
        value='<img src="/storage/posts/editor/staff.jpg" alt="Staff" width="300" class="aligncenter" data-aspect-ratio="3 / 4" data-object-fit="contain" data-object-position="center" data-border-radius="16px" />'
        onChange={onChange}
      />,
    );

    const image = await screen.findByAltText("Staff");
    expect(image.getAttribute("style")).toBe(
      "border-radius: 16px; aspect-ratio: 3 / 4; object-fit: contain; object-position: center;",
    );
  });
});
