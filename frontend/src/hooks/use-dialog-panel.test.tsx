import { act, cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { useDialogPanel } from "@/hooks/use-dialog-panel";

function Panel({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { panelRef, dialogProps } = useDialogPanel(open, onClose);
  if (!open) return null;
  return (
    <div ref={panelRef} {...dialogProps}>
      <button type="button">first</button>
      <button type="button">last</button>
    </div>
  );
}

afterEach(cleanup);

describe("useDialogPanel", () => {
  it("closes on Escape, moves focus in on open, returns it on close", async () => {
    const user = userEvent.setup();
    const opener = document.createElement("button");
    document.body.appendChild(opener);
    opener.focus();

    const onClose = vi.fn();
    const { rerender } = render(<Panel open onClose={onClose} />);

    const panel = screen.getByRole("dialog");
    expect(panel).toHaveAttribute("aria-modal", "true");
    // Focus moved into the panel on open.
    expect(panel.contains(document.activeElement)).toBe(true);

    await user.keyboard("{Escape}");
    expect(onClose).toHaveBeenCalledTimes(1);

    rerender(<Panel open={false} onClose={onClose} />);
    // Focus returned to the opener element on close.
    expect(document.activeElement).toBe(opener);
    opener.remove();
  });

  it("wraps Tab focus within the panel", async () => {
    const user = userEvent.setup();
    render(<Panel open onClose={vi.fn()} />);

    const first = screen.getByRole("button", { name: "first" });
    const last = screen.getByRole("button", { name: "last" });
    // Initial focus moved to the first focusable on open.
    expect(document.activeElement).toBe(first);
    await user.keyboard("{Tab}");
    expect(document.activeElement).toBe(last);
    // Tab at the end wraps back to the first focusable.
    await user.keyboard("{Tab}");
    expect(document.activeElement).toBe(first);
  });
});
