import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { WpBlockCanvas } from "./wp-block-canvas";
import { buildGalleryHtml } from "./wp-gallery-insert-dialog";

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
  vi.restoreAllMocks();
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

describe("WpBlockCanvas gallery editing", () => {
  const CAPTIONED_GALLERY =
    '<figure class="wp-block-gallery columns-3"><figure class="wp-block-image"><img src="/storage/gallery/one.jpg" alt="One" /><figcaption>First image caption</figcaption></figure><figure class="wp-block-image"><img src="/storage/gallery/two.jpg" alt="Two" /><figcaption>Second image caption</figcaption></figure><figcaption>Gallery caption</figcaption></figure><p></p>';

  it("opens a prefilled edit dialog for an existing gallery and applies changes", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const ref = { current: null as WpBlockCanvasHandle | null };
    const { container } = render(<WpBlockCanvas ref={ref} value={CAPTIONED_GALLERY} onChange={onChange} />);

    const gallery = await waitFor(() => {
      const element = container.querySelector(".wp-editor-canvas figure.wp-block-gallery.columns-3");
      expect(element).not.toBeNull();
      return element;
    });
    expect(gallery?.querySelectorAll("img")).toHaveLength(2);

    // Select inside the gallery the way the block list does (deterministic
    // selection — DOM-coordinate clicks cannot map to positions in jsdom).
    const editor = ref.current?.editor;
    if (!editor) throw new Error("canvas editor not exposed");
    let galleryPos = 0;
    editor.state.doc.descendants((node, pos) => {
      if (node.type.name === "wpGallery") {
        galleryPos = pos;
        return false;
      }
      return true;
    });
    editor.commands.setTextSelection(galleryPos + 1);

    await user.click(await screen.findByRole("button", { name: /edit galeri/i }));

    // The dialog is prefilled from the existing node.
    expect(screen.getAllByRole("button", { name: /hapus gambar/i })).toHaveLength(2);

    // Remove the first image and save.
    await user.click(screen.getAllByRole("button", { name: /hapus gambar/i })[0]);
    await user.click(screen.getByRole("button", { name: /simpan perubahan/i }));

    await waitFor(() => expect(onChange).toHaveBeenCalled());
    const html = String(onChange.mock.lastCall?.[0] ?? "");
    expect(html).toContain("columns-3");
    expect(html).toContain('src="/storage/gallery/two.jpg"');
    expect(html).toContain("Second image caption");
    expect(html).not.toContain('src="/storage/gallery/one.jpg"');
    expect(html).not.toContain("First image caption");
    // The gallery wrapper and its trailing gallery caption survive the edit.
    expect(html).toContain("wp-block-gallery");
    expect(html).toContain("Gallery caption");
  });

  it("hides the edit affordance outside galleries", async () => {
    const ref = { current: null as WpBlockCanvasHandle | null };
    render(<WpBlockCanvas ref={ref} value="<p>plain paragraph</p>" onChange={vi.fn()} />);
    await waitFor(() => expect(ref.current?.editor).not.toBeNull());
    // Move the caret into the plain paragraph without DOM-coordinate clicks
    // (ProseMirror's posAtCoords needs browser APIs jsdom lacks).
    ref.current!.editor!.commands.setTextSelection(1);
    await waitFor(() => expect(screen.queryByRole("button", { name: /edit galeri/i })).toBeNull());
  });
});

describe("WpBlockCanvas gallery rendering", () => {
  it("serializes gallery images as safe gallery children", () => {
    expect(
      buildGalleryHtml(
        [{ src: "/storage/gallery/photo.jpg?size=large&fit=cover", alt: 'Court "A" <Main>' }],
        "2",
      ),
    ).toBe(
      '<figure class="wp-block-gallery columns-2"><img src="/storage/gallery/photo.jpg?size=large&amp;fit=cover" alt="Court &quot;A&quot; &lt;Main&gt;" /></figure><p></p>',
    );
  });

  it.each(["post", "page"] as const)("keeps the gallery wrapper and images in the %s editor", async (postType) => {
    const { container } = render(
      <WpBlockCanvas
        value={buildGalleryHtml(
          [
            { src: "/storage/gallery/one.jpg", alt: "First image" },
            { src: "/storage/gallery/two.jpg", alt: "Second image" },
          ],
          "3",
        )}
        onChange={vi.fn()}
        postType={postType}
      />,
    );

    const gallery = await waitFor(() => {
      const element = container.querySelector(".wp-editor-canvas figure.wp-block-gallery.columns-3");
      expect(element).not.toBeNull();
      return element;
    });

    expect(gallery?.querySelectorAll("img")).toHaveLength(2);
  });

  it("preserves captions from existing gallery HTML", async () => {
    const { container } = render(
      <WpBlockCanvas
        value={'<figure class="wp-block-gallery columns-3"><figure class="wp-block-image"><img src="/storage/gallery/one.jpg" alt="One" /><figcaption>First image caption</figcaption></figure><figure class="wp-block-image"><img src="/storage/gallery/two.jpg" alt="Two" /><figcaption>Second image caption</figcaption></figure><figcaption>Gallery caption</figcaption></figure><p></p>'}
        onChange={vi.fn()}
      />,
    );

    const gallery = await waitFor(() => {
      const element = container.querySelector(".wp-editor-canvas figure.wp-block-gallery.columns-3");
      expect(element).not.toBeNull();
      return element;
    });

    expect(gallery?.querySelectorAll("img")).toHaveLength(2);
    expect(Array.from(gallery?.querySelectorAll("figcaption") ?? []).map((caption) => caption.textContent))
      .toEqual(["First image caption", "Second image caption", "Gallery caption"]);
  });

  it.each(["1", "5", "6", "7", "8"])("preserves the imported %s-column setting", async (columns) => {
    const { container } = render(
      <WpBlockCanvas
        value={`<figure class="wp-block-gallery columns-${columns}"><img src="/storage/gallery/one.jpg" alt="One" /></figure><p></p>`}
        onChange={vi.fn()}
      />,
    );

    await waitFor(() => {
      expect(container.querySelector(`.wp-editor-canvas figure.wp-block-gallery.columns-${columns}`)).not.toBeNull();
    });
  });

  it("keeps gallery images and captions when editor content is serialized", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const { container } = render(
      <WpBlockCanvas
        value={'<figure class="wp-block-gallery columns-3"><figure class="wp-block-image"><img src="/storage/gallery/one.jpg" alt="One" /><figcaption>First image caption</figcaption></figure><figure class="wp-block-image"><img src="/storage/gallery/two.jpg" alt="Two" /><figcaption>Second image caption</figcaption></figure><figcaption>Gallery caption</figcaption></figure><p></p>'}
        onChange={onChange}
      />,
    );
    const editor = container.querySelector<HTMLElement>(".wp-editor-canvas");

    if (!editor) throw new Error("Editor canvas did not render");
    editor.focus();
    await user.paste("After gallery");

    await waitFor(() => {
      expect(onChange).toHaveBeenCalledWith(expect.stringContaining('class="wp-block-gallery columns-3"'));
    });
    const savedHtml = String(onChange.mock.lastCall?.[0] ?? "");
    expect(savedHtml).toContain('src="/storage/gallery/one.jpg"');
    expect(savedHtml).toContain('src="/storage/gallery/two.jpg"');
    expect(savedHtml).toContain("First image caption");
    expect(savedHtml).toContain("Second image caption");
    expect(savedHtml).toContain("Gallery caption");
  });
});

describe("WpBlockCanvas YouTube hydration", () => {
  it("rejects unsupported YouTube URLs from the slash inserter", async () => {
    const user = userEvent.setup();
    const prompt = vi.spyOn(window, "prompt").mockReturnValue("https://music.youtube.com/embed/abc123/extra");
    const alert = vi.spyOn(window, "alert").mockImplementation(() => undefined);
    const { container } = render(<WpBlockCanvas value="<p>before</p>" onChange={vi.fn()} />);

    await user.click(await screen.findByRole("button", { name: "YouTube" }));

    expect(prompt).toHaveBeenCalledWith("URL YouTube");
    expect(alert).toHaveBeenCalledWith("URL YouTube tidak valid.");
    expect(container.querySelector('div[data-youtube-video] iframe')).toBeNull();
    prompt.mockRestore();
    alert.mockRestore();
  });

  it("canonicalizes a valid URL inserted with the slash inserter", async () => {
    const user = userEvent.setup();
    const prompt = vi.spyOn(window, "prompt").mockReturnValue("https://www.youtube.com/watch?v=abc123");
    const { container } = render(<WpBlockCanvas value="<p>before</p>" onChange={vi.fn()} />);

    await user.click(await screen.findByRole("button", { name: "YouTube" }));

    await waitFor(() => {
      expect(container.querySelector('div[data-youtube-video] iframe')).not.toBeNull();
    });
    expect(container.querySelector('div[data-youtube-video] iframe')?.getAttribute("src"))
      .toContain("youtube-nocookie.com/embed/abc123");
    prompt.mockRestore();
  });

  it("rejects unsupported YouTube URLs when pasted", async () => {
    const user = userEvent.setup();
    const { container } = render(<WpBlockCanvas value="<p>before</p>" onChange={vi.fn()} />);
    const editor = container.querySelector<HTMLElement>(".wp-editor-canvas");

    if (!editor) throw new Error("Editor canvas did not render");
    editor.focus();
    await user.paste("https://music.youtube.com/embed/abc123/extra");

    expect(container.querySelector('div[data-youtube-video] iframe')).toBeNull();
  });

  it("canonicalizes a valid YouTube URL pasted into the editor", async () => {
    const user = userEvent.setup();
    const { container } = render(<WpBlockCanvas value="<p>before</p>" onChange={vi.fn()} />);
    const editor = container.querySelector<HTMLElement>(".wp-editor-canvas");

    if (!editor) throw new Error("Editor canvas did not render");
    editor.focus();
    await user.paste("https://www.youtube.com/watch?v=abc123");

    await waitFor(() => {
      expect(container.querySelector('div[data-youtube-video] iframe')).not.toBeNull();
    });
    expect(container.querySelector('div[data-youtube-video] iframe')?.getAttribute("src"))
      .toContain("youtube-nocookie.com/embed/abc123");
  });

  it.each(["post", "page"] as const)(
    "restores a legacy bare YouTube iframe in the %s editor",
    async (postType) => {
      const { container } = render(
        <WpBlockCanvas
          value='<p>Intro</p><iframe src="https://www.youtube.com/embed/abc123" width="640" height="360"></iframe><p>Outro</p>'
          onChange={vi.fn()}
          postType={postType}
        />,
      );

      await waitFor(() => {
        expect(container.querySelector('div[data-youtube-video] iframe')).not.toBeNull();
      });

      expect(container.querySelector('div[data-youtube-video] iframe')?.getAttribute("src"))
        .toContain("youtube-nocookie.com/embed/abc123");
    },
  );

  it("does not treat a bare iframe from an untrusted host as a YouTube block", async () => {
    const { container } = render(
      <WpBlockCanvas
        value='<iframe src="https://youtube.com.evil.test/embed/abc123"></iframe>'
        onChange={vi.fn()}
      />,
    );

    await waitFor(() => expect(container.querySelector(".wp-editor-canvas")).not.toBeNull());
    expect(container.querySelector("div[data-youtube-video]")).toBeNull();
  });

  it("rejects a spoofed YouTube iframe inside the canonical wrapper", async () => {
    const { container } = render(
      <WpBlockCanvas
        value='<div data-youtube-video=""><iframe src="https://youtube.com.evil.test/embed/abc123"></iframe></div>'
        onChange={vi.fn()}
      />,
    );

    await waitFor(() => expect(container.querySelector(".wp-editor-canvas")).not.toBeNull());
    expect(container.querySelector('div[data-youtube-video] iframe')).toBeNull();
  });

  it("continues to hydrate a valid canonical YouTube wrapper", async () => {
    const { container } = render(
      <WpBlockCanvas
        value='<div data-youtube-video=""><iframe src="https://www.youtube.com/embed/abc123" width="640" height="360"></iframe></div>'
        onChange={vi.fn()}
      />,
    );

    await waitFor(() => {
      expect(container.querySelector('div[data-youtube-video] iframe')).not.toBeNull();
    });
  });

  it("restores legacy YouTube embed URLs with a trailing slash", async () => {
    const { container } = render(
      <WpBlockCanvas
        value='<iframe src="https://www.youtube.com/embed/abc123/"></iframe>'
        onChange={vi.fn()}
      />,
    );

    await waitFor(() => {
      expect(container.querySelector('div[data-youtube-video] iframe')).not.toBeNull();
    });
    expect(container.querySelector('div[data-youtube-video] iframe')?.getAttribute("src"))
      .toContain("/embed/abc123/");
  });

  it.each(["m.youtube.com", "music.youtube.com"])(
    "normalizes the Tiptap-supported %s embed host for persistence",
    async (host) => {
      const { container } = render(
        <WpBlockCanvas
          value={`<iframe src="https://${host}/embed/abc123"></iframe>`}
          onChange={vi.fn()}
        />,
      );

      await waitFor(() => {
        expect(container.querySelector('div[data-youtube-video] iframe')).not.toBeNull();
      });
      expect(container.querySelector('div[data-youtube-video] iframe')?.getAttribute("src"))
        .toBe("https://www.youtube-nocookie.com/embed/abc123");
    },
  );

  it.each([
    ["//www.youtube.com/embed/abc123", "https://www.youtube-nocookie.com/embed/abc123"],
    ["//m.youtube.com/embed/abc123", "https://www.youtube-nocookie.com/embed/abc123"],
  ])("normalizes protocol-relative YouTube source %s", async (source, expected) => {
    const { container } = render(
      <WpBlockCanvas value={`<iframe src="${source}"></iframe>`} onChange={vi.fn()} />,
    );

    await waitFor(() => {
      expect(container.querySelector('div[data-youtube-video] iframe')).not.toBeNull();
    });
    expect(container.querySelector('div[data-youtube-video] iframe')?.getAttribute("src"))
      .toBe(expected);
  });

  it.each([
    ["watch", "https://www.youtube.com/watch?v=abc123"],
    ["short", "https://youtu.be/abc123"],
    ["shorts", "https://www.youtube.com/shorts/abc123"],
    ["short embed", "https://youtu.be/embed/abc123"],
  ])("canonicalizes a wrapped legacy %s URL", async (_format, src) => {
    const { container } = render(
      <WpBlockCanvas
        value={`<div data-youtube-video=""><iframe src="${src}"></iframe></div>`}
        onChange={vi.fn()}
      />,
    );

    await waitFor(() => {
      expect(container.querySelector('div[data-youtube-video] iframe')).not.toBeNull();
    });
    expect(container.querySelector('div[data-youtube-video] iframe')?.getAttribute("src"))
      .toContain("youtube-nocookie.com/embed/abc123");
  });

  it.each([
    ["http embed", "http://www.youtube.com/embed/abc123"],
    ["scheme-less watch", "www.youtube.com/watch?v=abc123"],
  ])("upgrades a wrapped legacy %s URL to HTTPS", async (_format, src) => {
    const { container } = render(
      <WpBlockCanvas
        value={`<div data-youtube-video=""><iframe src="${src}"></iframe></div>`}
        onChange={vi.fn()}
      />,
    );

    await waitFor(() => {
      expect(container.querySelector('div[data-youtube-video] iframe')).not.toBeNull();
    });
    expect(container.querySelector('div[data-youtube-video] iframe')?.getAttribute("src"))
      .toContain("https://www.youtube-nocookie.com/embed/abc123");
  });

  it("preserves the embedded video start timestamp", async () => {
    const { container } = render(
      <WpBlockCanvas
        value='<div data-youtube-video=""><iframe src="https://www.youtube.com/embed/abc123?start=30"></iframe></div>'
        onChange={vi.fn()}
      />,
    );

    await waitFor(() => {
      expect(container.querySelector('div[data-youtube-video] iframe')).not.toBeNull();
    });
    expect(container.querySelector('div[data-youtube-video] iframe')?.getAttribute("src"))
      .toContain("start=30");
  });

  it.each([
    ["numeric t parameter", "https://www.youtube.com/watch?v=abc123&t=42", "start=42"],
    ["timestamp t parameter", "https://youtu.be/abc123?t=1m30s", "start=90"],
  ])("canonicalizes the %s to an embed start time", async (_label, src, start) => {
    const { container } = render(
      <WpBlockCanvas
        value={`<div data-youtube-video=""><iframe src="${src}"></iframe></div>`}
        onChange={vi.fn()}
      />,
    );

    await waitFor(() => {
      expect(container.querySelector('div[data-youtube-video] iframe')).not.toBeNull();
    });
    expect(container.querySelector('div[data-youtube-video] iframe')?.getAttribute("src"))
      .toContain(start);
  });

  it("drops unsafe embedded start values", async () => {
    const { container } = render(
      <WpBlockCanvas
        value='<div data-youtube-video=""><iframe src="https://www.youtube.com/embed/abc123?start=999999999999999999999"></iframe></div>'
        onChange={vi.fn()}
      />,
    );

    await waitFor(() => {
      expect(container.querySelector('div[data-youtube-video] iframe')).not.toBeNull();
    });
    expect(container.querySelector('div[data-youtube-video] iframe')?.getAttribute("src"))
      .not.toContain("start=");
  });

  it("normalizes URL casing before validating a legacy YouTube iframe", async () => {
    const { container } = render(
      <WpBlockCanvas
        value='<div data-youtube-video=""><iframe src="HTTPS://WWW.YOUTUBE.COM/embed/abc123"></iframe></div>'
        onChange={vi.fn()}
      />,
    );

    await waitFor(() => {
      expect(container.querySelector('div[data-youtube-video] iframe')).not.toBeNull();
    });
    expect(container.querySelector('div[data-youtube-video] iframe')?.getAttribute("src"))
      .toContain("youtube-nocookie.com/embed/abc123");
  });

  it.each([
    "https://music.youtube.com/embed/abc123/extra",
    "https://youtu.be/embed/abc123/extra",
  ])("rejects Tiptap-valid but noncanonical iframe path %s", async (src) => {
    const { container } = render(
      <WpBlockCanvas
        value={`<div data-youtube-video=""><iframe src="${src}"></iframe></div>`}
        onChange={vi.fn()}
      />,
    );

    await waitFor(() => expect(container.querySelector(".wp-editor-canvas")).not.toBeNull());
    expect(container.querySelector('div[data-youtube-video] iframe')).toBeNull();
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
    // Assert the declarations, not jsdom's serialization of them: jsdom 31
    // expands a single-axis object-position to "center center", which is the
    // same computed position. src/lib/image-style.ts is what builds the text.
    const style = image.getAttribute("style") ?? "";
    expect(style).toContain("border-radius: 16px;");
    expect(style).toContain("aspect-ratio: 3 / 4;");
    expect(style).toContain("object-fit: contain;");
    expect(style).toMatch(/object-position: center( center)?;/);
  });

  it("keeps a standalone image figure out of an auto-created gallery", async () => {
    const ref = { current: null as WpBlockCanvasHandle | null };
    render(
      <WpBlockCanvas
        value={'<figure class="wp-block-image alignnone"><img src="/storage/posts/editor/one.jpg" alt="One" /></figure><p></p>'}
        onChange={vi.fn()}
        ref={ref}
      />,
    );
    await waitFor(() => expect(ref.current?.editor).not.toBeNull());

    const html = ref.current!.editor!.getHTML();
    expect(html).toContain('class="wp-block-image alignnone"');
    expect(html).not.toContain("wp-block-gallery");
  });

  it("serializes an authored height as an inline style", async () => {
    const ref = { current: null as WpBlockCanvasHandle | null };
    render(
      <WpBlockCanvas
        value={'<img src="/storage/posts/editor/tall.jpg" alt="Tall" width="300" height="200" />'}
        onChange={vi.fn()}
        ref={ref}
      />,
    );
    await waitFor(() => expect(ref.current?.editor).not.toBeNull());

    const html = ref.current!.editor!.getHTML();
    expect(html).toContain('height="200"');
    expect(html).toContain("height: 200px;");
  });
});
