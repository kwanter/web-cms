import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { DocumentSettings } from "@/components/cms/wp-editor/sidebar/document-settings";
import { PdfViewerPanel } from "@/components/cms/wp-editor/sidebar/pdf-viewer-panel";
import { createEmptyWpDocument } from "@/components/cms/wp-editor/wp-editor-api";

afterEach(() => {
  cleanup();
});

describe("PdfViewerPanel (spec-feature-pdf-viewer-toggle §3.3 REQ-008)", () => {
  it("reflects the document toggle state", () => {
    const { rerender } = render(
      <PdfViewerPanel document={createEmptyWpDocument("post")} onChange={vi.fn()} />,
    );
    // Radix Checkbox exposes state via aria-checked, not input.checked.
    expect(screen.getByRole("checkbox").getAttribute("aria-checked")).toBe("true");

    rerender(
      <PdfViewerPanel
        document={{ ...createEmptyWpDocument("post"), pdfViewerEnabled: false }}
        onChange={vi.fn()}
      />,
    );
    expect(screen.getByRole("checkbox").getAttribute("aria-checked")).toBe("false");
  });

  it("dispatches a document patch when toggled", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<PdfViewerPanel document={createEmptyWpDocument("post")} onChange={onChange} />);

    await user.click(screen.getByRole("checkbox"));

    expect(onChange).toHaveBeenCalledWith({ pdfViewerEnabled: false });
  });
});

describe("DocumentSettings renders the toggle for both document types (AC-009)", () => {
  it.each(["post", "page"] as const)("shows the pdf viewer panel for %s editors", async (type) => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <DocumentSettings
        document={createEmptyWpDocument(type)}
        onChange={onChange}
        onSlugChange={vi.fn()}
      />,
    );

    expect(screen.getByText("PDF Viewer")).toBeInTheDocument();
    await user.click(screen.getByRole("checkbox"));
    expect(onChange).toHaveBeenCalledWith(expect.objectContaining({ pdfViewerEnabled: false }));
  });
});
