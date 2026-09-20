import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { SyncStatusCard } from "./sync-status-card";

import type { AdminIntegrationRun } from "@/lib/cms-admin-types";

const run: AdminIntegrationRun = {
  id: 3,
  integration_name: "rss",
  source: null,
  status: "success",
  items_synced: 4,
  error_message: null,
  started_at: "2026-08-13T10:00:00Z",
  finished_at: "2026-08-13T10:30:00Z",
};

describe("SyncStatusCard", () => {
  afterEach(cleanup);

  it("renders the last-sync time from the run", () => {
    render(
      <SyncStatusCard
        run={run}
        title="Status Sinkronisasi RSS"
        summary="4 item tersimpan"
        syncing={false}
        onSync={vi.fn()}
      />,
    );

    expect(screen.getByText("Status Sinkronisasi RSS")).toBeInTheDocument();
    expect(screen.getByText("4 item tersimpan")).toBeInTheDocument();
    expect(screen.getByText(/terakhir:/i)).toHaveTextContent(/Agu 2026/);
  });

  it("maps run status to the badge variant and localized label", () => {
    const { rerender } = render(
      <SyncStatusCard
        run={{ ...run, status: "success" }}
        title="Status Sinkronisasi RSS"
        summary="4 item tersimpan"
        syncing={false}
        onSync={vi.fn()}
      />,
    );
    expect(screen.getByText("Berhasil")).toHaveAttribute(
      "data-variant",
      "default",
    );

    rerender(
      <SyncStatusCard
        run={{ ...run, status: "partial" }}
        title="Status Sinkronisasi RSS"
        summary="2 item tersimpan"
        syncing={false}
        onSync={vi.fn()}
      />,
    );
    expect(screen.getByText("Sebagian")).toHaveAttribute(
      "data-variant",
      "secondary",
    );

    rerender(
      <SyncStatusCard
        run={{ ...run, status: "failed", error_message: "Gagal terhubung ke SIPP" }}
        title="Status Sinkronisasi RSS"
        summary="0 item tersimpan"
        syncing={false}
        onSync={vi.fn()}
      />,
    );
    expect(screen.getByText("Gagal")).toHaveAttribute(
      "data-variant",
      "destructive",
    );
    expect(screen.getByText("Gagal terhubung ke SIPP")).toBeInTheDocument();
  });

  it("shows the never-synced state with the per-page fallback variant", () => {
    render(
      <SyncStatusCard
        run={null}
        title="Status Sinkronisasi YouTube"
        summary="0 aktif / 0 item tersimpan"
        syncing={false}
        onSync={vi.fn()}
        fallbackVariant="outline"
      />,
    );

    expect(screen.getByText("Belum pernah")).toHaveAttribute(
      "data-variant",
      "outline",
    );
  });

  it("disables the sync button while syncing", () => {
    render(
      <SyncStatusCard
        run={run}
        title="Status Sinkronisasi RSS"
        summary="4 item tersimpan"
        syncing
        onSync={vi.fn()}
      />,
    );

    expect(
      screen.getByRole("button", { name: "Menyinkronkan..." }),
    ).toBeDisabled();
  });

  it("fires onSync on click", async () => {
    const onSync = vi.fn();
    const user = userEvent.setup();
    render(
      <SyncStatusCard
        run={run}
        title="Status Sinkronisasi RSS"
        summary="4 item tersimpan"
        syncing={false}
        onSync={onSync}
      />,
    );

    await user.click(
      screen.getByRole("button", { name: "Sinkronisasi Sekarang" }),
    );
    expect(onSync).toHaveBeenCalledTimes(1);
  });
});
