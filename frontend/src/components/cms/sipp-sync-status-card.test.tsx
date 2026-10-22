import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { SippSyncStatusCard } from "./sipp-sync-status-card";

import type { AdminSippPingResponse } from "@/lib/cms-admin-types";

const reachablePing: AdminSippPingResponse = {
  reachable: true,
  host: "sipp.pn-tanahgrogot.go.id",
  resolved_ips: ["38.210.84.2"],
  private_ip: false,
  http_status: 200,
  key: { configured: true, sent: true, valid: true },
  message: "SIPP web dapat dijangkau dari hosting; API key diterima.",
  checked_at: "2026-10-15T08:00:00+08:00",
};

const unreachablePing: AdminSippPingResponse = {
  reachable: false,
  host: "sipp.pn-tanahgrogot.go.id",
  resolved_ips: ["38.210.84.2"],
  private_ip: false,
  http_status: null,
  key: { configured: true, sent: true, valid: null },
  message: "Tidak dapat terhubung ke SIPP web: Connection refused [resolves to 38.210.84.2]",
};

describe("SippSyncStatusCard ping", () => {
  afterEach(cleanup);

  it("labels removed schedules without claiming old runs permanently deleted data", () => {
    render(
      <SippSyncStatusCard
        run={{
          id: 1,
          integration_name: "sipp",
          source: null,
          status: "success",
          items_synced: 1,
          error_message: null,
          started_at: "2026-10-22T08:00:00+08:00",
          finished_at: null,
          meta: {
            operation: "single_date",
            requested_dates: ["2026-10-22"],
            successful_dates: ["2026-10-22"],
            failed_dates: [],
            warnings: [],
            rows_upserted: 1,
            rows_deactivated: 2,
          },
        }}
        syncing={false}
        lockMessage={null}
        onSyncRolling={vi.fn()}
        onSyncDate={vi.fn()}
      />,
    );

    expect(screen.getByText("2 jadwal dikeluarkan")).toBeInTheDocument();
  });

  it("renders the reachability check button", () => {
    render(
      <SippSyncStatusCard
        run={null}
        syncing={false}
        lockMessage={null}
        onSyncRolling={vi.fn()}
        onSyncDate={vi.fn()}
        onPing={vi.fn()}
      />,
    );

    expect(screen.getByRole("button", { name: "Cek Jangkauan Hosting" })).toBeInTheDocument();
  });

  it("calls onPing when the reachability button is clicked", async () => {
    const onPing = vi.fn();
    const user = userEvent.setup();

    render(
      <SippSyncStatusCard
        run={null}
        syncing={false}
        lockMessage={null}
        onSyncRolling={vi.fn()}
        onSyncDate={vi.fn()}
        onPing={onPing}
      />,
    );

    await user.click(screen.getByRole("button", { name: "Cek Jangkauan Hosting" }));
    expect(onPing).toHaveBeenCalledTimes(1);
  });

  it("shows the reachable result with resolved address and key status", () => {
    render(
      <SippSyncStatusCard
        run={null}
        syncing={false}
        lockMessage={null}
        onSyncRolling={vi.fn()}
        onSyncDate={vi.fn()}
        onPing={vi.fn()}
        pinging={false}
        pingResult={reachablePing}
      />,
    );

    expect(screen.getByText("Dapat dijangkau")).toBeInTheDocument();
    expect(screen.getByText(/38\.210\.84\.2/)).toBeInTheDocument();
    expect(screen.getByText(/API key diterima/)).toBeInTheDocument();
  });

  it("shows the unreachable result with the diagnostic message", () => {
    render(
      <SippSyncStatusCard
        run={null}
        syncing={false}
        lockMessage={null}
        onSyncRolling={vi.fn()}
        onSyncDate={vi.fn()}
        onPing={vi.fn()}
        pinging={false}
        pingResult={unreachablePing}
      />,
    );

    expect(screen.getByText("Tidak dapat dijangkau")).toBeInTheDocument();
    expect(screen.getByText(/Connection refused/)).toBeInTheDocument();
  });

  it("shows a checking state while the ping is in flight", () => {
    render(
      <SippSyncStatusCard
        run={null}
        syncing={false}
        lockMessage={null}
        onSyncRolling={vi.fn()}
        onSyncDate={vi.fn()}
        onPing={vi.fn()}
        pinging
        pingResult={null}
      />,
    );

    expect(screen.getByText("Memeriksa jangkauan ke SIPP web...")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Memeriksa..." })).toBeDisabled();
  });
});
