import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { AdminApiError, ValidationError } from "@/lib/cms-admin-client";

import CmsLoginPage from "./page";

const { loginMock, pushMock, reloadMock } = vi.hoisted(() => ({
  loginMock: vi.fn(),
  pushMock: vi.fn(),
  reloadMock: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: pushMock, replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(""),
}));

vi.mock("@/hooks/use-auth", () => ({
  useAuth: () => ({
    isAuthenticated: false,
    isLoading: false,
    login: loginMock,
  }),
}));

vi.mock("next/link", () => ({
  default: ({ href, children }: { href: string; children: React.ReactNode }) => (
    <a href={href}>{children}</a>
  ),
}));

beforeEach(() => {
  loginMock.mockReset();
  pushMock.mockReset();
  reloadMock.mockReset();
  Object.defineProperty(window, "location", {
    configurable: true,
    writable: true,
    value: {
      href: "http://localhost:3000/cms/login",
      reload: reloadMock,
    },
  });
});

afterEach(() => {
  cleanup();
});

async function submitLogin() {
  const user = userEvent.setup();
  render(<CmsLoginPage />);
  await user.type(screen.getByLabelText("NIP"), "199001012020011001");
  await user.type(screen.getByLabelText("Password"), "rahasia");
  await user.click(screen.getByRole("button", { name: "Masuk" }));
}

describe("CMS login — stale security token", () => {
  it("explains the token expired and offers a reload on 419", async () => {
    loginMock.mockRejectedValue(new AdminApiError(419, { message: "CSRF token mismatch" }));

    await submitLogin();

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(
      "Token keamanan telah kedaluwarsa atau tidak valid. Silakan muat ulang halaman ini.",
    );

    await userEvent.click(screen.getByRole("button", { name: "Muat ulang halaman" }));
    expect(reloadMock).toHaveBeenCalledTimes(1);
  });

  it("keeps the generic error and offers no reload for other failures", async () => {
    loginMock.mockRejectedValue(new AdminApiError(500, { message: "boom" }));

    await submitLogin();

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Terjadi kesalahan. Silakan coba lagi.",
    );
    expect(
      screen.queryByRole("button", { name: "Muat ulang halaman" }),
    ).not.toBeInTheDocument();
  });

  it("still surfaces field errors from validation failures", async () => {
    loginMock.mockRejectedValue(new ValidationError({ nip: ["NIP tidak terdaftar"] }));

    await submitLogin();

    expect(
      await screen.findByText("NIP tidak terdaftar", { selector: "#nip-error" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Muat ulang halaman" }),
    ).not.toBeInTheDocument();
  });
});
