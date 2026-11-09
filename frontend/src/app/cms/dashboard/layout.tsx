"use client";

import { Menu, X } from "lucide-react";
import Link from "next/link";
import { useRouter, usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import { EditorDirtyProvider, useEditorDirty } from "@/components/cms/editor-dirty";
import { useAuth } from "@/hooks/use-auth";
import { isStaffDashboardPathAllowed } from "@/lib/cms-dashboard-access";
import { NAV_ITEMS, type NavItem } from "@/lib/cms-dashboard-nav";
import { isWordPressImportEnabled } from "@/lib/wordpress-import-utils";



/**
 * Wraps the dashboard shell with EditorDirtyProvider and, while an editor is
 * dirty, intercepts clicks on internal anchors (capture phase) to confirm
 * before in-app navigation. Complements beforeunload (tab close / external).
 */
function DirtyNavShell({ children }: { children: React.ReactNode }) {
  return (
    <EditorDirtyProvider>
      <DirtyNavShellInner>{children}</DirtyNavShellInner>
    </EditorDirtyProvider>
  );
}

function DirtyNavShellInner({ children }: { children: React.ReactNode }) {
  const { isDirty } = useEditorDirty();
  const shellRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isDirty) return;
    const shell = shellRef.current;
    if (!shell) return;

    const onClickCapture = (event: MouseEvent) => {
      if (
        event.defaultPrevented ||
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey
      ) {
        return;
      }
      const anchor =
        event.target instanceof Element ? event.target.closest("a") : null;
      if (!anchor) return;
      const href = anchor.getAttribute("href");
      // Internal routes only; skip external links, hashes, and plain targets.
      if (!href || !href.startsWith("/") || href.startsWith("//")) return;
      if (!window.confirm("Perubahan belum disimpan. Tinggalkan halaman?")) {
        event.preventDefault();
        event.stopPropagation();
      }
    };

    shell.addEventListener("click", onClickCapture, true);
    return () => shell.removeEventListener("click", onClickCapture, true);
  }, [isDirty]);

  return (
    <div className="dashboard-shell" ref={shellRef}>
      {children}
    </div>
  );
}

export default function DashboardLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const { user, logout, isLoading, sessionStatus, retrySessionCheck, hasRole } = useAuth();
  const pathname = usePathname();
  const router = useRouter();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const staffPathDenied =
    user?.role === "staff_humas" && !isStaffDashboardPathAllowed(pathname);

  // Redirect to login only when the backend actually said "no session".
  // `unavailable` means the check could not complete, so redirecting would
  // throw away a session that is probably still valid.
  useEffect(() => {
    if (!isLoading && sessionStatus !== "unavailable" && !user) {
      router.push("/cms/login");
    }
  }, [isLoading, sessionStatus, user, router]);

  useEffect(() => {
    if (!isLoading && staffPathDenied) {
      router.replace("/cms/dashboard/posts");
    }
  }, [isLoading, staffPathDenied, router]);

  if (isLoading) {
    return (
      <div className="dashboard-shell dashboard-shell--loading">
        <p>Memuat...</p>
      </div>
    );
  }

  if (sessionStatus === "unavailable") {
    return (
      <div className="dashboard-loading">
        <div className="mx-auto max-w-md space-y-3 p-6 text-center">
          <p className="text-lg font-semibold text-slate-900">Tidak dapat memverifikasi sesi</p>
          <p className="text-sm text-slate-600">
            Server tidak merespons. Sesi Anda kemungkinan masih aktif — coba lagi sebelum
            masuk ulang.
          </p>
          <button
            className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800"
            type="button"
            onClick={retrySessionCheck}
          >
            Coba lagi
          </button>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="dashboard-loading">
        <div className="dashboard-loading__spinner">
          <svg viewBox="0 0 50 50">
            <circle
              cx="25"
              cy="25"
              r="20"
              fill="none"
              stroke="currentColor"
              strokeWidth="4"
              strokeDasharray="80"
              strokeDashoffset="60"
            />
          </svg>
        </div>
        <p className="dashboard-loading__text">Mengalihkan...</p>
      </div>
    );
  }

  if (staffPathDenied) {
    return (
      <div className="dashboard-shell dashboard-shell--loading">
        <p>Mengalihkan...</p>
      </div>
    );
  }

  const visibleNavItems = NAV_ITEMS.filter(
    (item) =>
      (!item.roles || item.roles.some((r) => hasRole(r))) &&
      (user.role !== "staff_humas" || isStaffDashboardPathAllowed(item.href)) &&
      (item.href !== "/cms/dashboard/wordpress-import" || isWordPressImportEnabled()),
  );

  return (
    <DirtyNavShell>
      {/* Mobile backdrop */}
      {sidebarOpen && (
        <div
          className="dashboard-backdrop"
          onClick={() => setSidebarOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Mobile drawer */}
      <aside className={`dashboard-sidebar ${sidebarOpen ? "dashboard-sidebar--open" : ""}`}>
        <div className="dashboard-sidebar__header">
          <Link href="/cms/dashboard" className="dashboard-sidebar__logo">
            CMS Admin
          </Link>
          <button
            className="dashboard-sidebar__close"
            onClick={() => setSidebarOpen(false)}
            aria-label="Tutup menu"
            type="button"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="dashboard-sidebar__nav">
          {visibleNavItems.map((item) => {
            let isActive = false;
            if (item.href === "/cms/dashboard") {
              isActive = pathname === "/cms/dashboard";
            } else if (item.href === "/cms/dashboard/files") {
              // Exact match only — /files/trash has its own nav item
              isActive = pathname === "/cms/dashboard/files";
            } else {
              isActive = pathname.startsWith(item.href);
            }

            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setSidebarOpen(false)}
                className={`dashboard-sidebar__link ${isActive ? "dashboard-sidebar__link--active" : ""}`}
              >
                <svg
                  className="dashboard-sidebar__icon"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth={1.5}
                >
                  <path strokeLinecap="round" strokeLinejoin="round" d={item.icon} />
                </svg>
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>
      </aside>

      <div className="dashboard-main">
        <header className="dashboard-header">
          <button
            className="dashboard-header__hamburger"
            onClick={() => setSidebarOpen((v) => !v)}
            aria-label="Buka menu"
            type="button"
          >
            <Menu className="w-5 h-5" />
          </button>
          <div className="dashboard-header__user">
            <span className="dashboard-header__name">{user?.name}</span>
            <span className="dashboard-header__role">
              {user?.role === "admin_it" ? "Admin IT" : "Staff Humas"}
            </span>
          </div>
          <button
            onClick={async () => {
              await logout();
              router.push("/cms/login");
            }}
            className="dashboard-header__logout"
            type="button"
          >
            Keluar
          </button>
        </header>

        <main className="dashboard-content">{children}</main>
      </div>
    </DirtyNavShell>
  );
}
