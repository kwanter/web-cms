import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { AuthProvider } from "@/contexts/auth-context";
/* eslint-disable import/order */
import { useAuth } from "@/hooks/use-auth";
/* eslint-enable import/order */
// ── Mock the admin client module ────────────────────────────

const { MockValidationError } = vi.hoisted(() => {
  class MockValidationError extends Error {
    fieldErrors: Record<string, string[]>;
    constructor(fieldErrors: Record<string, string[]>) {
      super("Validation error");
      this.name = "ValidationError";
      this.fieldErrors = fieldErrors;
    }
  }
  return { MockValidationError };
});

vi.mock("@/lib/cms-admin-client", () => ({
  getAuthUser: vi.fn(),
  login: vi.fn(),
  logout: vi.fn(),
  setUnauthorizedHandler: vi.fn(),
  ValidationError: MockValidationError,
}));

// ── Mock next/navigation ────────────────────────────────────

const pushMock = vi.fn();
const replaceMock = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: pushMock, replace: replaceMock }),
  usePathname: () => "/login",
}));

import { getAuthUser, login, logout } from "@/lib/cms-admin-client";

afterEach(cleanup);

// ── Test component that uses auth ───────────────────────────

function AuthConsumer() {
  const {
    user,
    sessionStatus,
    isAuthenticated,
    isLoading,
    hasRole,
    isAdminIt,
    canManageContent,
    retrySessionCheck,
  } = useAuth();

  return (
    <div>
      <span data-testid="session-status">{sessionStatus}</span>
      <button type="button" onClick={retrySessionCheck}>Retry session</button>
      <span data-testid="loading">{String(isLoading)}</span>
      <span data-testid="authenticated">{String(isAuthenticated)}</span>
      <span data-testid="user-name">{user?.name ?? "none"}</span>
      <span data-testid="user-role">{user?.role ?? "none"}</span>
      <span data-testid="is-admin-it">{String(isAdminIt)}</span>
      <span data-testid="can-manage">{String(canManageContent)}</span>
      <span data-testid="has-role-admin">{String(hasRole("admin_it"))}</span>
      <span data-testid="has-role-staff">{String(hasRole("staff_humas"))}</span>
    </div>
  );
}

describe("AuthContext", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("starts in loading state and checks session", async () => {
    vi.mocked(getAuthUser).mockResolvedValue(null);

    render(
      <AuthProvider>
        <AuthConsumer />
      </AuthProvider>,
    );

    expect(screen.getByTestId("loading").textContent).toBe("true");

    await waitFor(() => {
      expect(screen.getByTestId("loading").textContent).toBe("false");
    });

    expect(getAuthUser).toHaveBeenCalledOnce();
    expect(screen.getByTestId("authenticated").textContent).toBe("false");
    expect(screen.getByTestId("user-name").textContent).toBe("none");
  });

  it("restores authenticated user from session", async () => {
    vi.mocked(getAuthUser).mockResolvedValue({
      user: {
        id: 1,
        nip: "198501012010011001",
        name: "Admin Test",
        role: "admin_it",
        last_login_at: null,
      },
    });

    render(
      <AuthProvider>
        <AuthConsumer />
      </AuthProvider>,
    );

    await waitFor(() => {
      expect(screen.getByTestId("authenticated").textContent).toBe("true");
    });

    expect(screen.getByTestId("user-name").textContent).toBe("Admin Test");
    expect(screen.getByTestId("user-role").textContent).toBe("admin_it");
    expect(screen.getByTestId("is-admin-it").textContent).toBe("true");
    expect(screen.getByTestId("can-manage").textContent).toBe("true");
    expect(screen.getByTestId("has-role-admin").textContent).toBe("true");
    expect(screen.getByTestId("has-role-staff").textContent).toBe("false");
  });

  it("handles staff_humas role correctly", async () => {
    vi.mocked(getAuthUser).mockResolvedValue({
      user: {
        id: 2,
        nip: "199001012015012001",
        name: "Staff Test",
        role: "staff_humas",
        last_login_at: null,
      },
    });

    render(
      <AuthProvider>
        <AuthConsumer />
      </AuthProvider>,
    );

    await waitFor(() => {
      expect(screen.getByTestId("authenticated").textContent).toBe("true");
    });

    expect(screen.getByTestId("is-admin-it").textContent).toBe("false");
    expect(screen.getByTestId("can-manage").textContent).toBe("true");
    expect(screen.getByTestId("has-role-admin").textContent).toBe("false");
    expect(screen.getByTestId("has-role-staff").textContent).toBe("true");
  });

  it("marks an unverifiable session unavailable and recovers on retry", async () => {
    const user = userEvent.setup();
    vi.mocked(getAuthUser).mockRejectedValueOnce(new Error("Network error"));

    render(
      <AuthProvider>
        <AuthConsumer />
      </AuthProvider>,
    );

    await waitFor(() => {
      expect(screen.getByTestId("session-status").textContent).toBe("unavailable");
    });
    expect(screen.getByTestId("authenticated").textContent).toBe("false");

    vi.mocked(getAuthUser).mockResolvedValue({
      user: {
        id: 3,
        nip: "198501012010011003",
        name: "Pulih",
        role: "admin_it",
        last_login_at: null,
      },
    });

    await user.click(screen.getByRole("button", { name: "Retry session" }));

    await waitFor(() => {
      expect(screen.getByTestId("session-status").textContent).toBe("authenticated");
    });
    expect(screen.getByTestId("user-name").textContent).toBe("Pulih");
  });

  it("stays logged out when session check fails", async () => {
    vi.mocked(getAuthUser).mockRejectedValue(new Error("Network error"));

    render(
      <AuthProvider>
        <AuthConsumer />
      </AuthProvider>,
    );

    await waitFor(() => {
      expect(screen.getByTestId("loading").textContent).toBe("false");
    });

    expect(screen.getByTestId("authenticated").textContent).toBe("false");
  });
});

// ── Login flow test ─────────────────────────────────────────

function LoginConsumer() {
  const { isAuthenticated, isLoading, login: doLogin } = useAuth();
  const [error, setError] = useState<string | null>(null);

  const handleLogin = async () => {
    try {
      await doLogin({ nip: "198501012010011001", password: "secret" });
    } catch (err: unknown) {
      if (err instanceof MockValidationError) {
        setError(err.fieldErrors.nip?.[0] ?? "Validation failed");
      } else {
        setError("Login failed");
      }
    }
  };

  if (isLoading) return <p>Loading...</p>;
  if (isAuthenticated) return <p>Logged in!</p>;

  return (
    <div>
      {error && <p role="alert">{error}</p>}
      <button onClick={handleLogin}>Login</button>
    </div>
  );
}

describe("Login flow", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("logs in successfully", async () => {
    const user = userEvent.setup();
    vi.mocked(getAuthUser).mockResolvedValue(null);
    vi.mocked(login).mockResolvedValue({
      user: {
        id: 1,
        nip: "198501012010011001",
        name: "Admin Test",
        role: "admin_it",
        last_login_at: null,
      },
      message: "Login berhasil",
    });

    render(
      <AuthProvider>
        <LoginConsumer />
      </AuthProvider>,
    );

    await waitFor(() => {
      expect(screen.queryByText("Loading...")).toBeNull();
    });

    await user.click(screen.getByRole("button", { name: "Login" }));

    await waitFor(() => {
      expect(screen.getByText("Logged in!")).toBeInTheDocument();
    });

    expect(login).toHaveBeenCalledWith({
      nip: "198501012010011001",
      password: "secret",
    });
  });

  it("handles validation errors", async () => {
    const user = userEvent.setup();
    vi.mocked(getAuthUser).mockResolvedValue(null);
    vi.mocked(login).mockRejectedValue(
      new MockValidationError({ nip: ["NIP tidak ditemukan"] }),
    );

    render(
      <AuthProvider>
        <LoginConsumer />
      </AuthProvider>,
    );

    await waitFor(() => {
      expect(screen.queryByText("Loading...")).toBeNull();
    });

    await user.click(screen.getByRole("button", { name: "Login" }));

    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent("NIP tidak ditemukan");
    });
  });

  it("handles generic login failure", async () => {
    const user = userEvent.setup();
    vi.mocked(getAuthUser).mockResolvedValue(null);
    vi.mocked(login).mockRejectedValue(new Error("Server error"));

    render(
      <AuthProvider>
        <LoginConsumer />
      </AuthProvider>,
    );

    await waitFor(() => {
      expect(screen.queryByText("Loading...")).toBeNull();
    });

    await user.click(screen.getByRole("button", { name: "Login" }));

    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent("Login failed");
    });
  });
});

// ── Logout flow ─────────────────────────────────────────────

function LogoutConsumer() {
  const { isAuthenticated, isLoading, logout: doLogout } = useAuth();

  if (isLoading) return <p>Loading...</p>;

  return (
    <div>
      <span data-testid="auth">{String(isAuthenticated)}</span>
      <button onClick={() => doLogout()}>Logout</button>
    </div>
  );
}

function ClearAuthConsumer() {
  const auth = useAuth();
  const clearAuthState =
    "clearAuthState" in auth && typeof auth.clearAuthState === "function"
      ? auth.clearAuthState
      : undefined;

  return (
    <div>
      <span data-testid="clear-auth-available">{String(!!clearAuthState)}</span>
      <span data-testid="auth">{String(auth.isAuthenticated)}</span>
      <button disabled={!clearAuthState} onClick={() => clearAuthState?.()}>
        Clear auth state
      </button>
    </div>
  );
}

describe("Logout flow", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("clears user on logout", async () => {
    const user = userEvent.setup();
    vi.mocked(getAuthUser).mockResolvedValue({
      user: {
        id: 1,
        nip: "198501012010011001",
        name: "Admin Test",
        role: "admin_it",
        last_login_at: null,
      },
    });
    vi.mocked(logout).mockResolvedValue(undefined);

    render(
      <AuthProvider>
        <LogoutConsumer />
      </AuthProvider>,
    );

    await waitFor(() => {
      expect(screen.getByTestId("auth").textContent).toBe("true");
    });

    await user.click(screen.getByRole("button", { name: "Logout" }));

    await waitFor(() => {
      expect(screen.getByTestId("auth").textContent).toBe("false");
    });

    expect(logout).toHaveBeenCalledOnce();
  });
});

// ── D6: cross-tab + tab-return session sync ─────────────────

describe("Cross-tab auth sync", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(logout).mockResolvedValue(undefined);
    window.localStorage.clear();
  });

  afterEach(() => {
    window.localStorage.clear();
    window.history.replaceState({}, "", "/");
    window.dispatchEvent(new Event("visibilitychange"));
    cleanup();
  });

  it("clears user when another tab broadcasts logout via storage", async () => {
    vi.mocked(getAuthUser).mockResolvedValue({
      user: {
        id: 1,
        nip: "198501012010011001",
        name: "Admin Test",
        role: "admin_it",
        last_login_at: null,
      },
    });

    render(
      <AuthProvider>
        <LogoutConsumer />
      </AuthProvider>,
    );

    await waitFor(() => {
      expect(screen.getByTestId("auth").textContent).toBe("true");
    });

    // Simulate another tab's logout marker write.
    window.localStorage.setItem("web-cms:logout", String(Date.now()));
    window.dispatchEvent(
      new StorageEvent("storage", { key: "web-cms:logout" }),
    );

    await waitFor(() => {
      expect(screen.getByTestId("auth").textContent).toBe("false");
    });
  });

  it("broadcasts the logout marker for other tabs", async () => {
    const user = userEvent.setup();
    vi.mocked(getAuthUser).mockResolvedValue({
      user: {
        id: 1,
        nip: "198501012010011001",
        name: "Admin Test",
        role: "admin_it",
        last_login_at: null,
      },
    });

    render(
      <AuthProvider>
        <LogoutConsumer />
      </AuthProvider>,
    );

    await waitFor(() => {
      expect(screen.getByTestId("auth").textContent).toBe("true");
    });

    await user.click(screen.getByRole("button", { name: "Logout" }));

    await waitFor(() => {
      expect(screen.getByTestId("auth").textContent).toBe("false");
    });
    // vitest.setup stubs localStorage with a no-op mock — assert the write.
    expect(window.localStorage.setItem).toHaveBeenCalledWith(
      "web-cms:logout",
      expect.any(String),
    );
  });

  it("clears the current auth state and broadcasts logout without another API request", async () => {
    const user = userEvent.setup();
    vi.mocked(getAuthUser).mockResolvedValue({
      user: {
        id: 1,
        nip: "198501012010011001",
        name: "Admin Test",
        role: "admin_it",
        last_login_at: null,
      },
    });

    render(
      <AuthProvider>
        <ClearAuthConsumer />
      </AuthProvider>,
    );

    await waitFor(() => {
      expect(screen.getByTestId("auth").textContent).toBe("true");
    });
    expect(screen.getByTestId("clear-auth-available").textContent).toBe("true");

    await user.click(screen.getByRole("button", { name: "Clear auth state" }));

    await waitFor(() => {
      expect(screen.getByTestId("auth").textContent).toBe("false");
    });
    expect(window.localStorage.setItem).toHaveBeenCalledWith(
      "web-cms:logout",
      expect.any(String),
    );
    expect(logout).not.toHaveBeenCalled();
  });

  it("re-checks the session on tab focus and logs out when it is gone", async () => {
    vi.mocked(getAuthUser)
      .mockResolvedValueOnce({
        user: {
          id: 1,
          nip: "198501012010011001",
          name: "Admin Test",
          role: "admin_it",
          last_login_at: null,
        },
      })
      // Session gone by the time the tab regains focus.
      .mockResolvedValueOnce(null);

    render(
      <AuthProvider>
        <LogoutConsumer />
      </AuthProvider>,
    );

    await waitFor(() => {
      expect(screen.getByTestId("auth").textContent).toBe("true");
    });

    window.dispatchEvent(new Event("focus"));

    await waitFor(() => {
      expect(screen.getByTestId("auth").textContent).toBe("false");
    });
    expect(getAuthUser).toHaveBeenCalledTimes(2);
  });
});
