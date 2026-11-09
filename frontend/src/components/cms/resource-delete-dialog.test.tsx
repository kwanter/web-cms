import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { ResourceDeleteDialog } from "./resource-delete-dialog";

describe("ResourceDeleteDialog", () => {
  afterEach(cleanup);

  it("calls onCancel from the cancel button", async () => {
    const onCancel = vi.fn();
    const user = userEvent.setup();
    render(
      <ResourceDeleteDialog
        open
        title="Hapus Berita"
        description="Yakin?"
        deleting={false}
        onCancel={onCancel}
        onConfirm={vi.fn()}
      />,
    );

    await user.click(screen.getByRole("button", { name: "Batal" }));
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it("calls onCancel when the dialog is dismissed with Escape", async () => {
    const onCancel = vi.fn();
    const user = userEvent.setup();
    render(
      <ResourceDeleteDialog
        open
        title="Hapus Berita"
        description="Yakin?"
        deleting={false}
        onCancel={onCancel}
        onConfirm={vi.fn()}
      />,
    );

    await user.keyboard("{Escape}");
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it("ignores Escape dismissals while deleting", async () => {
    const onCancel = vi.fn();
    const user = userEvent.setup();
    render(
      <ResourceDeleteDialog
        open
        title="Hapus Berita"
        description="Yakin?"
        deleting
        onCancel={onCancel}
        onConfirm={vi.fn()}
      />,
    );

    await user.keyboard("{Escape}");
    expect(onCancel).not.toHaveBeenCalled();
  });

  it("calls onConfirm from the destructive button", async () => {
    const onConfirm = vi.fn();
    const user = userEvent.setup();
    render(
      <ResourceDeleteDialog
        open
        title="Hapus Berita"
        description="Yakin?"
        deleting={false}
        onCancel={vi.fn()}
        onConfirm={onConfirm}
      />,
    );

    await user.click(screen.getByRole("button", { name: "Hapus" }));
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it("disables both buttons and shows progress while deleting", () => {
    render(
      <ResourceDeleteDialog
        open
        title="Hapus Berita"
        description="Yakin?"
        deleting
        onCancel={vi.fn()}
        onConfirm={vi.fn()}
      />,
    );

    expect(screen.getByRole("button", { name: "Batal" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Menghapus..." })).toBeDisabled();
  });

  it("shows the failure inside the dialog so a retry has visible feedback", () => {
    render(
      <ResourceDeleteDialog
        open
        title="Hapus Berita"
        description="Yakin?"
        deleting={false}
        error="API error 500"
        onCancel={vi.fn()}
        onConfirm={vi.fn()}
      />,
    );

    expect(screen.getByRole("alert")).toHaveTextContent("API error 500");
  });

  it("renders no alert when the last attempt had no failure", () => {
    render(
      <ResourceDeleteDialog
        open
        title="Hapus Berita"
        description="Yakin?"
        deleting={false}
        onCancel={vi.fn()}
        onConfirm={vi.fn()}
      />,
    );

    expect(screen.queryByRole("alert")).toBeNull();
  });
});
