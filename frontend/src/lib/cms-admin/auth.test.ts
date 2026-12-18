import { beforeEach, describe, expect, it, vi } from "vitest";

const { adminRequestMock, resetCsrfTokenMock } = vi.hoisted(() => ({
  adminRequestMock: vi.fn(),
  resetCsrfTokenMock: vi.fn(),
}));

vi.mock("./core", () => ({
  adminRequest: adminRequestMock,
  AdminApiError: class extends Error {
    status = 0;
  },
  resetCsrfToken: resetCsrfTokenMock,
}));

import * as authApi from "./auth";

describe("changePassword", () => {
  beforeEach(() => {
    adminRequestMock.mockReset();
    adminRequestMock.mockResolvedValue({ message: "Password berhasil diubah." });
  });

  it("sends the new password and confirmation to the authenticated password endpoint", async () => {
    const changePassword = Reflect.get(authApi, "changePassword");

    expect(typeof changePassword).toBe("function");
    if (typeof changePassword !== "function") return;

    const request = {
      current_password: "OldStrongPass123",
      password: "NewStrongPass123",
      password_confirmation: "NewStrongPass123",
    };

    await changePassword(request);

    expect(adminRequestMock).toHaveBeenCalledWith("auth/password", {
      method: "PUT",
      body: request,
    });
  });
});

describe("login", () => {
  beforeEach(() => {
    adminRequestMock.mockReset();
    resetCsrfTokenMock.mockReset();
    adminRequestMock.mockResolvedValue({
      user: { id: 1, name: "Admin", nip: "199309172020121010", role: "admin_it" },
    });
  });

  it("posts credentials via adminRequest and resets the cached CSRF token afterward", async () => {
    const credentials = {
      nip: "199309172020121010",
      password: "Password123!",
    };

    await authApi.login(credentials);

    expect(adminRequestMock).toHaveBeenCalledWith("auth/login", {
      method: "POST",
      body: credentials,
    });
    expect(resetCsrfTokenMock).toHaveBeenCalledTimes(1);
  });
});
