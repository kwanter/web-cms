"use client";

import { Menu, X } from "lucide-react";
import Link from "next/link";
import { useRouter, usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import { EditorDirtyProvider, useEditorDirty } from "@/components/cms/editor-dirty";
import { useAuth } from "@/hooks/use-auth";
import { isStaffDashboardPathAllowed } from "@/lib/cms-dashboard-access";
import { isWordPressImportEnabled } from "@/lib/wordpress-import-utils";

type NavItem = {
  href: string;
  label: string;
  icon: string;
  roles?: Array<"admin_it" | "staff_humas">;
};

const NAV_ITEMS: NavItem[] = [
  { href: "/cms/dashboard", label: "Dashboard", icon: "M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6" },
  { href: "/cms/dashboard/posts", label: "Berita", icon: "M19 20H5a2 2 0 01-2-2V6a2 2 0 012-2h10a2 2 0 012 2v1m2 13a2 2 0 01-2-2V7m2 13a2 2 0 002-2V9a2 2 0 00-2-2h-2m-4-3H9M7 16h6M7 8h6v4H7V8z", roles: ["admin_it", "staff_humas"] },
  { href: "/cms/dashboard/pages", label: "Halaman", icon: "M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z", roles: ["admin_it", "staff_humas"] },
  { href: "/cms/dashboard/gallery", label: "Galeri", icon: "M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z", roles: ["admin_it", "staff_humas"] },
  { href: "/cms/dashboard/files", label: "Berkas", icon: "M5 19a2 2 0 01-2-2V7a2 2 0 012-2h4l2 2h4a2 2 0 012 2v1M5 19h14a2 2 0 002-2v-5a2 2 0 00-2-2H9a2 2 0 00-2 2v5a2 2 0 01-2 2z", roles: ["admin_it", "staff_humas"] },
  { href: "/cms/dashboard/files/trash", label: "Sampah", icon: "M19 7l-.867 14.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6a1 1 0 001 1h6a1 1 0 001-1v-6m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10", roles: ["admin_it", "staff_humas"] },
  { href: "/cms/dashboard/collections", label: "Koleksi", icon: "M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10", roles: ["admin_it", "staff_humas"] },
  { href: "/cms/dashboard/menus", label: "Menu", icon: "M4 6h16M4 12h16M4 18h16", roles: ["admin_it", "staff_humas"] },
  { href: "/cms/dashboard/wordpress-import", label: "Import WordPress", icon: "M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5M7.5 7.5L12 3m0 0l4.5 4.5M12 3v13.5", roles: ["admin_it"] },
  { href: "/cms/dashboard/maklumat-pelayanan", label: "Maklumat Pelayanan", icon: "M4 5a2 2 0 012-2h12a2 2 0 012 2v14a2 2 0 01-2 2H6a2 2 0 01-2-2V5zm3 3h10M7 12h10M7 16h6", roles: ["admin_it"] },
  { href: "/cms/dashboard/applications", label: "Aplikasi", icon: "M4 5a1 1 0 011-1h14a1 1 0 011 1v2a1 1 0 01-1 1H5a1 1 0 01-1-1V5zM4 13a1 1 0 011-1h6a1 1 0 011 1v6a1 1 0 01-1 1H5a1 1 0 01-1-1v-6zM16 13a1 1 0 011-1h2a1 1 0 011 1v6a1 1 0 01-1 1h-2a1 1 0 01-1-1v-6z", roles: ["admin_it", "staff_humas"] },
  { href: "/cms/dashboard/surveys", label: "Survei", icon: "M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z", roles: ["admin_it", "staff_humas"] },
  { href: "/cms/dashboard/statistics", label: "Statistik", icon: "M7 12l3-3 3 3 4-4M8 21l4-4 4 4M3 4h18M4 4h16v12a1 1 0 01-1 1H5a1 1 0 01-1-1V4z", roles: ["admin_it", "staff_humas"] },
  { href: "/cms/dashboard/visitors", label: "Pengunjung", icon: "M17 20h5v-2a4 4 0 00-3-3.87M9 20H4v-2a4 4 0 013-3.87m6-1.13a4 4 0 100-8 4 4 0 000 8zm6-1a3 3 0 100-6 3 3 0 000 6zM7 8a3 3 0 100-6 3 3 0 000 6z", roles: ["admin_it", "staff_humas"] },
  { href: "/cms/dashboard/sipp-schedules", label: "Jadwal Sidang", icon: "M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z", roles: ["admin_it", "staff_humas"] },
  { href: "/cms/dashboard/rss-feeds", label: "RSS Feed", icon: "M19 20H5a2 2 0 01-2-2V6a2 2 0 012-2h10a2 2 0 012 2v1m2 13a2 2 0 01-2-2V7m2 13a2 2 0 002-2V9a2 2 0 00-2-2h-2m-4-3H9M7 16h6M7 8h6v4H7V8z", roles: ["admin_it", "staff_humas"] },
  { href: "/cms/dashboard/youtube-feed", label: "YouTube Feed", icon: "M14.752 11.168l-3.197-2.132A1 1 0 0010 9.87v4.263a1 1 0 001.555.832l3.197-2.132a1 1 0 000-1.664zM21 12a9 9 0 11-18 0 9 9 0 0118 0z", roles: ["admin_it", "staff_humas"] },
  { href: "/cms/dashboard/users", label: "Pengguna", icon: "M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z", roles: ["admin_it"] },
  { href: "/cms/dashboard/audit-logs", label: "Log Audit", icon: "M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-3 7h3m-3 4h3m-6-4h.01M9 16h.01", roles: ["admin_it"] },
  { href: "/cms/dashboard/system-updates", label: "Update Sistem", icon: "M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15", roles: ["admin_it"] },
  { href: "/cms/dashboard/accessibility", label: "Aksesibilitas", icon: "M12 3a3 3 0 100 6 3 3 0 000-6zM4 10h16M8 10v10m8-10v10M12 10v4m0 0l-3 6m3-6l3 6", roles: ["admin_it"] },
  { href: "/cms/dashboard/text-to-speech", label: "Text to Speech", icon: "M11 5L6 9H2v6h4l5 4V5zm6.54 1.46a8 8 0 010 11.08m-2.83-8.25a4 4 0 010 5.66", roles: ["admin_it"] },
  { href: "/cms/dashboard/settings", label: "Pengaturan", icon: "M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.066 2.573c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.573 1.066c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.066-2.573c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z M15 12a3 3 0 11-6 0 3 3 0 016 0z", roles: ["admin_it"] },
  { href: "/cms/dashboard/password", label: "Ubah Password", icon: "M16 10V7a4 4 0 00-8 0v3m-2 0h12a2 2 0 012 2v7a2 2 0 01-2 2H6a2 2 0 01-2-2v-7a2 2 0 012-2zm6 4v3", roles: ["admin_it", "staff_humas"] },
];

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
  const { user, logout, isLoading, hasRole } = useAuth();
  const pathname = usePathname();
  const router = useRouter();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const staffPathDenied =
    user?.role === "staff_humas" && !isStaffDashboardPathAllowed(pathname);

  // Redirect to login when session is cleared (not loading + no user)
  useEffect(() => {
    if (!isLoading && !user) {
      router.push("/cms/login");
    }
  }, [isLoading, user, router]);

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
