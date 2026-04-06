"use client";

import {
  createContext,
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

import {
  getAuthUser,
  login as apiLogin,
  logout as apiLogout,
} from "@/lib/cms-admin-client";

import type { AuthUser, LoginRequest, UserRole } from "@/lib/cms-admin-types";

export type AuthContextValue = {
  user: AuthUser | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (credentials: LoginRequest) => Promise<void>;
  logout: () => Promise<void>;
  hasRole: (role: UserRole) => boolean;
  isAdminIt: boolean;
  canManageContent: boolean;
};

export const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [isLoading, setIsLoading] = useState(true);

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
        // Session invalid — stay logged out
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });

    return () => {
      cancelled = true;
    };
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
      setUser(null);
    }
  }, []);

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
      hasRole,
      isAdminIt: user?.role === "admin_it",
      canManageContent: user?.role === "admin_it" || user?.role === "staff_humas",
    }),
    [user, isLoading, login, logout, hasRole],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
