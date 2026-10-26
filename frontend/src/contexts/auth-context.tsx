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
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (credentials: LoginRequest) => Promise<void>;
  logout: () => Promise<void>;
  clearAuthState: () => void;
  hasRole: (role: UserRole) => boolean;
  isAdminIt: boolean;
  canManageContent: boolean;
};

export const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const userRef = useRef(user);
  useEffect(() => {
    userRef.current = user;
  }, [user]);

  // Check existing session on mount
  useEffect(() => {
    let cancelled = false;

    getAuthUser()
      .then((result) => {
        if (!cancelled && result?.user) {
          setUser(result.user);
        }
      })
      .catch(() => {
        // 401 already maps to null (logged out). Anything else (backend down,
        // network error) must not vanish silently — the shell looks logged-out
        // while the session may be fine.
        if (!cancelled) {
          toast.error("Gagal memuat sesi", {
            description: "Periksa koneksi ke server, lalu coba lagi.",
            action: {
              label: "Coba lagi",
              onClick: () => window.location.reload(),
            },
          });
        }
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  // Cross-tab logout: another tab clearing the session broadcasts via
  // localStorage; clear local user state here so this tab follows.
  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key === LOGOUT_BROADCAST_KEY) setUser(null);
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  // Re-validate on tab return: a cookie cleared elsewhere (or expired) is
  // only discoverable by asking the backend. Failures keep current state —
  // only an authoritative "no session" clears it.
  useEffect(() => {
    const recheck = () => {
      if (document.visibilityState !== "visible" || !userRef.current) return;
      getAuthUser()
        .then((result) => {
          if (!result?.user) setUser(null);
        })
        .catch(() => {
          // Network error — keep the current state.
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
    setUser(null);
    try {
      window.localStorage.setItem(LOGOUT_BROADCAST_KEY, String(Date.now()));
    } catch {
      // Storage unavailable (private mode) — single-tab logout still works.
    }
  }, []);

  // Global 401 interceptor: adminRequest invokes this on mid-session expiry.
  useEffect(() => {
    setUnauthorizedHandler(() => {
      setUser(null);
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
    setUser(result.user);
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
      isAuthenticated: user !== null,
      isLoading,
      login,
      logout,
      clearAuthState,
      hasRole,
      isAdminIt: user?.role === "admin_it",
      canManageContent: user?.role === "admin_it" || user?.role === "staff_humas",
    }),
    [user, isLoading, login, logout, clearAuthState, hasRole],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
