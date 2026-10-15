import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { issueSippPushTokenMock, hasRoleMock } = vi.hoisted(() => ({
  issueSippPushTokenMock: vi.fn(),
  hasRoleMock: vi.fn(() => true),
}));

vi.mock("@/lib/cms-admin-client", async () => {
  const actual = await vi.importActual<typeof import("@/lib/cms-admin-client")>(
    "@/lib/cms-admin-client",
  );

  return {
    ...actual,
    issueSippPushToken: issueSippPushTokenMock,
  };
});

vi.mock("@/hooks/use-auth", () => ({
  useAuth: () => ({ hasRole: hasRoleMock }),
}));

import { SippPushTokenCard } from "./sipp-push-token-card";

describe("SippPushTokenCard", () => {
  beforeEach(() => {
    issueSippPushTokenMock.mockReset();
    hasRoleMock.mockReset().mockReturnValue(true);
  });
  afterEach(cleanup);

  it("issues a push token and shows the ready-to-run command once", async () => {
    issueSippPushTokenMock.mockResolvedValue({
      token: "1|plain-text-token",
      command: "php artisan sipp:push --target=https://api.example --token=1|plain-text-token",
    });
    const user = userEvent.setup();

    render(<SippPushTokenCard />);

    await user.click(screen.getByRole("button", { name: "Terbitkan Token Push" }));

    await waitFor(() => expect(issueSippPushTokenMock).toHaveBeenCalledTimes(1));
    expect(await screen.findByText(/1\|plain-text-token/)).toBeInTheDocument();
    expect(screen.getByText(/php artisan sipp:push/)).toBeInTheDocument();
    expect(screen.getByText(/hanya ditampilkan sekali/i)).toBeInTheDocument();
  });

  it("surfaces an issuance failure", async () => {
    issueSippPushTokenMock.mockRejectedValue(new Error("boom"));
    const user = userEvent.setup();

    render(<SippPushTokenCard />);

    await user.click(screen.getByRole("button", { name: "Terbitkan Token Push" }));

    expect(await screen.findByText(/gagal menerbitkan token/i)).toBeInTheDocument();
  });

  it("renders nothing for non admin_it users", () => {
    hasRoleMock.mockReturnValue(false);

    const { container } = render(<SippPushTokenCard />);

    expect(container).toBeEmptyDOMElement();
  });
});
