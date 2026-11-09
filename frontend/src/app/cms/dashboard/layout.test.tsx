import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  auth: vi.fn(),
  pathname: "/cms/dashboard/posts",
  push: vi.fn(),
  replace: vi.fn(),
}));

vi.mock("@/hooks/use-auth", () => ({
  useAuth: () => mocks.auth(),
}));

vi.mock("next/navigation", () => ({
  usePathname: () => mocks.pathname,
  useRouter: () => ({ push: mocks.push, replace: mocks.replace }),
}));

import { isStaffDashboardPathAllowed } from "@/lib/cms-dashboard-access";
import { NAV_ITEMS } from "@/lib/cms-dashboard-nav";

import DashboardLayout from "./layout";

afterEach(cleanup);

describe("DashboardLayout role access", () => {
  beforeEach(() => {
    mocks.pathname = "/cms/dashboard/posts";
    mocks.push.mockReset();
    mocks.replace.mockReset();
    mocks.auth.mockReturnValue({
      user: {
        id: 2,
        nip: "198501012010011002",
        name: "Staff Humas",
        role: "staff_humas",
        last_login_at: null,
      },
      isLoading: false,
      logout: vi.fn(),
      hasRole: (role: string) => role === "staff_humas",
    });
  });

  it("shows staff only the approved CMS modules", () => {
    render(
      <DashboardLayout>
        <p>Berita content</p>
      </DashboardLayout>,
    );

    const navigation = screen.getByRole("navigation");
    for (const label of ["Berita", "Galeri", "Berkas", "Sampah", "Koleksi"]) {
      expect(within(navigation).getByRole("link", { name: label })).toBeInTheDocument();
    }
    expect(within(navigation).getByRole("link", { name: "Ubah Password" })).toBeInTheDocument();
    for (const label of ["Dashboard", "Halaman", "Menu", "Survei", "Pengaturan", "Role Model & Agen Perubahan", "Slider Beranda"]) {
      expect(within(navigation).queryByRole("link", { name: label })).not.toBeInTheDocument();
    }
  });

  it("redirects staff away from a disallowed direct CMS route before rendering its content", async () => {
    mocks.pathname = "/cms/dashboard/pages";

    render(
      <DashboardLayout>
        <p>Protected page content</p>
      </DashboardLayout>,
    );

    expect(screen.queryByText("Protected page content")).not.toBeInTheDocument();
    await waitFor(() => {
      expect(mocks.replace).toHaveBeenCalledWith("/cms/dashboard/posts");
    });
  });

  it("blocks staff from opening the homepage slider list directly", async () => {
    mocks.pathname = "/cms/dashboard/homepage-slides";

    render(
      <DashboardLayout>
        <p>Protected homepage slider content</p>
      </DashboardLayout>,
    );

    expect(screen.queryByText("Protected homepage slider content")).not.toBeInTheDocument();
    await waitFor(() => {
      expect(mocks.replace).toHaveBeenCalledWith("/cms/dashboard/posts");
    });
  });

  it("blocks staff from opening personnel profiles directly", async () => {
    mocks.pathname = "/cms/dashboard/personnel-profiles";

    render(
      <DashboardLayout>
        <p>Protected personnel profile content</p>
      </DashboardLayout>,
    );

    expect(screen.queryByText("Protected personnel profile content")).not.toBeInTheDocument();
    await waitFor(() => {
      expect(mocks.replace).toHaveBeenCalledWith("/cms/dashboard/posts");
    });
  });

  it("redirects to login after local auth state is cleared", async () => {
    mocks.auth.mockReturnValue({
      user: null,
      isLoading: false,
      logout: vi.fn(),
      hasRole: vi.fn(() => false),
    });

    render(
      <DashboardLayout>
        <p>Signed-in page content</p>
      </DashboardLayout>,
    );

    await waitFor(() => {
      expect(mocks.push).toHaveBeenCalledWith("/cms/login");
    });
  });

  it("keeps the full navigation for admin_it", () => {
    mocks.auth.mockReturnValue({
      user: {
        id: 1,
        nip: "198501012010011001",
        name: "Admin IT",
        role: "admin_it",
        last_login_at: null,
      },
      isLoading: false,
      logout: vi.fn(),
      hasRole: (role: string) => role === "admin_it",
    });

    render(
      <DashboardLayout>
        <p>Admin content</p>
      </DashboardLayout>,
    );

    const navigation = screen.getByRole("navigation");
    expect(within(navigation).getByRole("link", { name: "Dashboard" })).toBeInTheDocument();
    expect(within(navigation).getByRole("link", { name: "Halaman" })).toBeInTheDocument();
    expect(within(navigation).getByRole("link", { name: "Pengaturan" })).toBeInTheDocument();
    expect(within(navigation).getByRole("link", { name: "Ubah Password" })).toBeInTheDocument();
    expect(within(navigation).getByRole("link", { name: "Slider Beranda" })).toHaveAttribute(
      "href",
      "/cms/dashboard/homepage-slides",
    );
  });

  it("only labels staff_humas on nav items inside the staff allowlist", () => {
    for (const item of NAV_ITEMS) {
      if (item.roles?.includes("staff_humas")) {
        expect(isStaffDashboardPathAllowed(item.href), `${item.label} (${item.href})`).toBe(true);
      }
    }
  });

  it("offers a retry instead of redirecting when the session cannot be verified", async () => {
    const retry = vi.fn();
    mocks.auth.mockReturnValue({
      user: null,
      isLoading: false,
      sessionStatus: "unavailable",
      retrySessionCheck: retry,
      logout: vi.fn(),
      hasRole: () => false,
    });

    render(
      <DashboardLayout>
        <p>Berita content</p>
      </DashboardLayout>,
    );

    expect(await screen.findByText(/Tidak dapat memverifikasi sesi/)).toBeInTheDocument();
    expect(mocks.push).not.toHaveBeenCalled();
    expect(screen.queryByText("Berita content")).toBeNull();

    await userEvent.click(screen.getByRole("button", { name: "Coba lagi" }));
    expect(retry).toHaveBeenCalledTimes(1);
  });

  it("still redirects to login when the backend reported no session", async () => {
    mocks.auth.mockReturnValue({
      user: null,
      isLoading: false,
      sessionStatus: "anonymous",
      retrySessionCheck: vi.fn(),
      logout: vi.fn(),
      hasRole: () => false,
    });

    render(
      <DashboardLayout>
        <p>Berita content</p>
      </DashboardLayout>,
    );

    await waitFor(() => expect(mocks.push).toHaveBeenCalledWith("/cms/login"));
  });
});
