import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi, afterEach } from "vitest";

import { EditorDirtyProvider, useEditorDirty } from "@/components/cms/editor-dirty";

function Probe() {
  const { isDirty, setDirty } = useEditorDirty();
  return (
    <div>
      <span data-testid="dirty">{String(isDirty)}</span>
      <button type="button" onClick={() => setDirty(true)}>
        mark
      </button>
      <button type="button" onClick={() => setDirty(false)}>
        clear
      </button>
    </div>
  );
}

describe("EditorDirtyProvider", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("toggles dirty state through setDirty", () => {
    render(
      <EditorDirtyProvider>
        <Probe />
      </EditorDirtyProvider>,
    );
    expect(screen.getByTestId("dirty")).toHaveTextContent("false");
    fireEvent.click(screen.getByText("mark"));
    expect(screen.getByTestId("dirty")).toHaveTextContent("true");
    fireEvent.click(screen.getByText("clear"));
    expect(screen.getByTestId("dirty")).toHaveTextContent("false");
  });

  it("defaults to a no-op outside a provider", () => {
    expect(() =>
      render(
        <ProbeWithUnhandledDirty>
          <span>ok</span>
        </ProbeWithUnhandledDirty>,
      ),
    ).not.toThrow();
    expect(screen.getByText("ok")).toBeInTheDocument();
  });

  it("does not leak state when a consumer renders its own provider (shell regression)", () => {
    // Regression: DirtyNavShell used to call useEditorDirty() above the
    // EditorDirtyProvider it rendered, reading the no-op default forever.
    // A consumer must live INSIDE the provider to observe setDirty calls.
    function BrokenShell() {
      const { isDirty } = useEditorDirty();
      return (
        <EditorDirtyProvider>
          <Probe />
          <span data-testid="shell-dirty">{String(isDirty)}</span>
        </EditorDirtyProvider>
      );
    }
    render(<BrokenShell />);
    const marks = screen.getAllByText("mark");
    fireEvent.click(marks[marks.length - 1]);
    expect(screen.getAllByTestId("dirty").at(-1)).toHaveTextContent("true");
    expect(screen.getByTestId("shell-dirty")).toHaveTextContent("false");
  });
});

function ProbeWithUnhandledDirty({ children }: { children: React.ReactNode }) {
  const { setDirty } = useEditorDirty();
  return (
    <button type="button" onClick={() => setDirty(true)}>
      {children}
    </button>
  );
}
