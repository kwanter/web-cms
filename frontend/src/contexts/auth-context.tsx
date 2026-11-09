"use client";

import {
  createContext,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { toast } from "sonner";

import {
  INITIAL_AUTH_SESSION,
  transitionAuthSession,
  type AuthSessionStatus,
} from "@/contexts/auth-session";
import {
  getAuthUser,
  login as apiLogin,
  logout as apiLogout,
  setUnauthorizedHandler,
} from "@/lib/cms-admin-client";

import type { AuthUser, LoginRequest, UserRole } from "@/lib/cms-admin-types";

// localStorage marker broadcast by logout() — the storage event fires only in
// OTHER tabs, which is exactly the cross-tab sync we need.
const LOGOUT_BROADCAST_KEY = "web-cms:logout";

export type AuthContextValue = {
  user: AuthUser | null;
  /**
   * `unavailable` means the session could not be verified (backend down,
   * network error) — NOT that the operator is logged out. The shell must offer
   * a retry instead of redirecting to the login page.
   */
  sessionStatus: AuthSessionStatus;
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (credentials: LoginRequest) => Promise<void>;
  logout: () => Promise<void>;
  clearAuthState: () => void;
  retrySessionCheck: () => void;
  hasRole: (role: UserRole) => boolean;
  isAdminIt: boolean;
  canManageContent: boolean;
};

export const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState(INITIAL_AUTH_SESSION);
  const [retryToken, setRetryToken] = useState(0);
  const sessionRef = useRef(session);
  useEffect(() => {
    sessionRef.current = session;
  }, [session]);

  const user = session.user;

  // Check existing session on mount, and again whenever the operator retries
  // an unverifiable session.
  useEffect(() => {
    let cancelled = false;

    getAuthUser()
      .then((result) => {
        if (cancelled) return;
        setSession((state) =>
          result?.user
            ? transitionAuthSession(state, { type: "checkSucceeded", user: result.user })
            : transitionAuthSession(state, { type: "checkReturnedAnonymous" }),
        );
      })
      .catch(() => {
        // 401 already maps to null (logged out). Anything else (backend down,
        // network error) means the session is unknown, not gone.
        if (cancelled) return;
        setSession((state) => transitionAuthSession(state, { type: "checkFailed" }));
        toast.error("Gagal memuat sesi", {
          description: "Periksa koneksi ke server, lalu coba lagi.",
          action: {
            label: "Coba lagi",
            onClick: () => setRetryToken((token) => token + 1),
          },
        });
      });

    return () => {
      cancelled = true;
    };
  }, [retryToken]);

  // Cross-tab logout: another tab clearing the session broadcasts via
  // localStorage; clear local user state here so this tab follows.
  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key === LOGOUT_BROADCAST_KEY) {
        setSession((state) => transitionAuthSession(state, { type: "loggedOut" }));
      }
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  // Re-validate on tab return: a cookie cleared elsewhere (or expired) is
  // only discoverable by asking the backend. A failed recheck keeps the known
  // session — only an authoritative "no session" clears it.
  useEffect(() => {
    const recheck = () => {
      if (document.visibilityState !== "visible" || !sessionRef.current.user) return;
      getAuthUser()
        .then((result) => {
          setSession((state) =>
            result?.user
              ? transitionAuthSession(state, { type: "checkSucceeded", user: result.user })
              : transitionAuthSession(state, { type: "checkReturnedAnonymous" }),
          );
        })
        .catch(() => {
          setSession((state) => transitionAuthSession(state, { type: "checkFailed" }));
        });
    };
    document.addEventListener("visibilitychange", recheck);
    window.addEventListener("focus", recheck);
    return () => {
      document.removeEventListener("visibilitychange", recheck);
      window.removeEventListener("focus", recheck);
    };
  }, []);

  const clearAuthState = useCallback(() => {
    setSession((state) => transitionAuthSession(state, { type: "loggedOut" }));
    try {
      window.localStorage.setItem(LOGOUT_BROADCAST_KEY, String(Date.now()));
    } catch {
      // Storage unavailable (private mode) — single-tab logout still works.
    }
  }, []);

  const retrySessionCheck = useCallback(() => {
    // Show the loading screen again rather than leaving the retry button on a
    // screen that is already re-checking.
    setSession((state) => transitionAuthSession(state, { type: "checkStarted" }));
    setRetryToken((token) => token + 1);
  }, []);

  // Global 401 interceptor: adminRequest invokes this on mid-session expiry.
  useEffect(() => {
    setUnauthorizedHandler(() => {
      setSession((state) => transitionAuthSession(state, { type: "loggedOut" }));
      if (
        typeof window !== "undefined" &&
        window.location.pathname.startsWith("/cms") &&
        !window.location.pathname.startsWith("/cms/login")
      ) {
        const redirect = encodeURIComponent(
          window.location.pathname + window.location.search,
        );
        window.location.replace(`/cms/login?redirect=${redirect}`);
      }
    });
    return () => setUnauthorizedHandler(null);
  }, []);

  const login = useCallback(async (credentials: LoginRequest) => {
    const result = await apiLogin(credentials);
    setSession((state) =>
      transitionAuthSession(state, { type: "loggedIn", user: result.user }),
    );
  }, []);

  const logout = useCallback(async () => {
    try {
      await apiLogout();
    } catch {
      // Logout API failed — proceed to clear local state anyway
    } finally {
      clearAuthState();
    }
  }, [clearAuthState]);

  const hasRole = useCallback(
    (role: UserRole) => user?.role === role,
    [user],
  );

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      sessionStatus: session.status,
      isAuthenticated: session.status === "authenticated",
      isLoading: session.status === "checking",
      login,
      logout,
      clearAuthState,
      retrySessionCheck,
      hasRole,
      isAdminIt: user?.role === "admin_it",
      canManageContent:
        user?.role === "admin_it" || user?.role === "staff_humas",
    }),
    [user, session.status, login, logout, clearAuthState, retrySessionCheck, hasRole],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
