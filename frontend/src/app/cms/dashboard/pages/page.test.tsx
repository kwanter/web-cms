import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const replaceMock = vi.fn();
let searchParams = new URLSearchParams("");

vi.mock("next/navigation", () => ({
  useSearchParams: () => searchParams,
  usePathname: () => "/cms/dashboard/pages",
  useRouter: () => ({ replace: replaceMock, push: vi.fn() }),
}));

vi.mock("@/hooks/use-auth", () => ({
  useAuth: () => ({ hasRole: (role: string) => role === "admin_it" }),
}));

vi.mock("@/lib/cms-admin-client", async () => {
  const actual = await vi.importActual<typeof import("@/lib/cms-admin-client")>(
    "@/lib/cms-admin-client",
  );
  return {
    ...actual,
    adminList: vi.fn(),
    adminDelete: vi.fn(),
    adminDuplicate: vi.fn(),
    adminRestore: vi.fn(),
  };
});

import { adminList, adminDelete, adminRestore } from "@/lib/cms-admin-client";

import PagesPage from "./page";

import type { AdminPost } from "@/lib/cms-admin-types";

const pageFixture: AdminPost = {
  id: 9,
  title: "Halaman Profil",
  slug: "halaman-profil",
  excerpt: "Ringkasan halaman",
  content: "<p>Isi</p>",
  post_type: "page",
  type_category: null,
  status: "published",
  featured_image_path: null,
  featured_image_disk: null,
  video_url: null,
  sync_to_gallery: false,
  is_featured: false,
  pdf_viewer_enabled: true,
  seo_title: null,
  seo_description: null,
  published_at: "2026-08-01T00:00:00.000Z",
  author_id: 1,
  author: { id: 1, name: "Admin" },
  deleted_at: null,
  created_at: "2026-08-01T00:00:00.000Z",
  updated_at: "2026-08-01T00:00:00.000Z",
};

const paginated = (data: AdminPost[], lastPage = 1) => ({
  data,
  meta: { current_page: 1, last_page: lastPage, per_page: 10, total: data.length },
});

describe("PagesPage", () => {
  beforeEach(() => {
    replaceMock.mockClear();
    searchParams = new URLSearchParams("");
    vi.mocked(adminList).mockReset();
    vi.mocked(adminDelete).mockReset();
    vi.mocked(adminRestore).mockReset();
  });
  afterEach(cleanup);

  it("loads pages from the admin client and renders them", async () => {
    vi.mocked(adminList).mockResolvedValue(paginated([pageFixture]));

    render(<PagesPage />);

    await waitFor(() =>
      expect(adminList).toHaveBeenCalledWith(
        "admin/pages",
        expect.objectContaining({ page: 1 }),
        expect.any(AbortSignal),
      ),
    );
    expect((await screen.findAllByText(pageFixture.title)).length).toBeGreaterThan(0);
  });

  it("deletes a page through the right endpoint", async () => {
    vi.mocked(adminList).mockResolvedValue(paginated([pageFixture]));
    vi.mocked(adminDelete).mockResolvedValue(undefined);

    const user = userEvent.setup();
    render(<PagesPage />);

    const table = await screen.findByRole("table");
    const row = within(table).getByText(pageFixture.title).closest("tr");
    expect(row).not.toBeNull();
    await user.click(within(row as HTMLElement).getByRole("button"));

    const deleteButton = await screen.findByRole("menuitem", { name: /hapus/i });
    await user.click(deleteButton);

    const dialog = await screen.findByRole("dialog");
    await user.click(within(dialog).getByRole("button", { name: "Hapus" }));

    await waitFor(() =>
      expect(adminDelete).toHaveBeenCalledWith("admin/pages", pageFixture.id),
    );
  });

  it("renders the error state when the fetch fails", async () => {
    vi.mocked(adminList).mockRejectedValue(new Error("HTTP 500"));

    render(<PagesPage />);

    expect(await screen.findByText(/gagal memuat halaman/i)).toBeInTheDocument();
  });

  it("shows a trash-specific empty hint when the trash result set is empty", async () => {
    searchParams = new URLSearchParams("trashed=1");
    vi.mocked(adminList).mockResolvedValue(paginated([]));

    render(<PagesPage />);

    expect(
      (await screen.findAllByText("Halaman yang dihapus akan muncul di sini")).length,
    ).toBeGreaterThan(0);
    expect(screen.queryByText("Tambah halaman baru untuk memulai")).toBeNull();
  });

  it("paginates through the URL", async () => {
    vi.mocked(adminList).mockResolvedValue(paginated([pageFixture], 3));

    const user = userEvent.setup();
    render(<PagesPage />);

    expect(await screen.findByText(/halaman 1 dari 3/i)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Berikutnya" }));
    expect(replaceMock).toHaveBeenCalledWith("/cms/dashboard/pages?page=2", {
      scroll: false,
    });
  });

  it("lists trashed pages and restores them through the right endpoint", async () => {
    searchParams = new URLSearchParams("trashed=1");
    vi.mocked(adminList).mockResolvedValue(
      paginated([{ ...pageFixture, deleted_at: "2026-09-16T00:00:00.000Z" }]),
    );
    vi.mocked(adminRestore).mockResolvedValue({ ...pageFixture, deleted_at: null });

    const user = userEvent.setup();
    render(<PagesPage />);

    await waitFor(() =>
      expect(adminList).toHaveBeenCalledWith(
        "admin/pages",
        expect.objectContaining({ page: 1, trashed: "1" }),
        expect.any(AbortSignal),
      ),
    );

    const table = await screen.findByRole("table");
    const row = within(table).getByText(pageFixture.title).closest("tr");
    expect(row).not.toBeNull();
    await user.click(within(row as HTMLElement).getByRole("button", { name: /pulihkan/i }));

    await waitFor(() =>
      expect(adminRestore).toHaveBeenCalledWith("admin/pages", pageFixture.id),
    );
  });

  it("renders compact non-overflowing rows with HTML-stripped excerpts", async () => {
    const longTitle =
      "Informasi Profil Pengadilan Negeri Tanah Grogot dengan Judul Halaman yang Sangat Panjang";
    vi.mocked(adminList).mockResolvedValue(
      paginated([
        {
          ...pageFixture,
          title: longTitle,
          excerpt: "<p>Ringkasan halaman &amp; info</p>",
        },
      ]),
    );

    render(<PagesPage />);

    const table = await screen.findByRole("table");
    const titleLink = within(table).getByRole("link", { name: longTitle });
    expect(titleLink).toHaveClass("truncate");
    expect(titleLink).toHaveAttribute("title", longTitle);

    const titleCell = titleLink.closest("td");
    expect(titleCell).not.toBeNull();
    expect(titleCell).toHaveClass("max-w-0", "whitespace-normal");

    const excerptEl = within(table).getByText("Ringkasan halaman & info");
    expect(excerptEl).toHaveClass("truncate");
    expect(within(table).queryByText(/<p>/)).toBeNull();
  });
});
