import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  changePassword: vi.fn(),
  clearAuthState: vi.fn(),
}));

vi.mock("@/hooks/use-auth", () => ({
  useAuth: () => ({ clearAuthState: mocks.clearAuthState }),
}));

vi.mock("@/lib/cms-admin-client", () => ({
  changePassword: mocks.changePassword,
}));

import PasswordPage from "./page";

afterEach(cleanup);

describe("PasswordPage", () => {
  afterEach(() => vi.clearAllMocks());

  it("requires the current password, submits the change, and ends the session", async () => {
    const user = userEvent.setup();
    mocks.changePassword.mockResolvedValue({ message: "Password berhasil diubah." });

    render(<PasswordPage />);

    await user.type(screen.getByLabelText("Password saat ini"), "OldStrongPass123");
    await user.type(screen.getByLabelText("Password baru"), "NewStrongPass123");
    await user.type(screen.getByLabelText("Konfirmasi password baru"), "NewStrongPass123");
    await user.click(screen.getByRole("button", { name: "Ubah Password" }));

    await waitFor(() => expect(mocks.changePassword).toHaveBeenCalledWith({
      current_password: "OldStrongPass123",
      password: "NewStrongPass123",
      password_confirmation: "NewStrongPass123",
    }));
    expect(mocks.clearAuthState).toHaveBeenCalledOnce();
  });

  it("shows a server validation failure and stays on the password form", async () => {
    mocks.changePassword.mockRejectedValue(new Error("Password confirmation does not match."));

    render(<PasswordPage />);
    fireEvent.change(screen.getByLabelText("Password saat ini"), { target: { value: "OldStrongPass123" } });
    fireEvent.change(screen.getByLabelText("Password baru"), { target: { value: "NewStrongPass123" } });
    fireEvent.change(screen.getByLabelText("Konfirmasi password baru"), { target: { value: "NewStrongPass123" } });
    fireEvent.click(screen.getByRole("button", { name: "Ubah Password" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Password confirmation does not match.");
    expect(mocks.clearAuthState).not.toHaveBeenCalled();
  });

  it("toggles visibility of the new password inputs", async () => {
    const user = userEvent.setup();
    render(<PasswordPage />);

    const newPassword = screen.getByLabelText("Password baru");
    const confirmation = screen.getByLabelText("Konfirmasi password baru");
    expect(newPassword).toHaveAttribute("type", "password");
    expect(confirmation).toHaveAttribute("type", "password");

    await user.click(screen.getByRole("button", { name: "Tampilkan password" }));
    expect(newPassword).toHaveAttribute("type", "text");

    await user.click(screen.getByRole("button", { name: "Tampilkan konfirmasi password" }));
    expect(confirmation).toHaveAttribute("type", "text");

    await user.click(screen.getByRole("button", { name: "Sembunyikan password" }));
    expect(newPassword).toHaveAttribute("type", "password");
  });

  it("reflects password strength while typing", async () => {
    const user = userEvent.setup();
    render(<PasswordPage />);

    const newPassword = screen.getByLabelText("Password baru");
    await user.type(newPassword, "abc");
    expect(screen.getByText("Sangat lemah")).toBeInTheDocument();

    await user.type(newPassword, "Abcdef1!");
    expect(screen.getByText("Sangat kuat")).toBeInTheDocument();
  });
});
