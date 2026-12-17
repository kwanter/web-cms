import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const replaceMock = vi.fn();
let searchParams = new URLSearchParams("");

vi.mock("next/navigation", () => ({
  useSearchParams: () => searchParams,
  usePathname: () => "/cms/dashboard/posts",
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
    adminRestore: vi.fn(),
  };
});

import { adminList, adminDelete, adminRestore } from "@/lib/cms-admin-client";

import PostsPage from "./page";

import type { AdminPost } from "@/lib/cms-admin-types";

const post: AdminPost = {
  id: 7,
  title: "Sidang Perdana Perkara Pidana",
  slug: "sidang-perdana",
  excerpt: "Ringkasan singkat",
  content: "<p>Isi</p>",
  post_type: "post",
  type_category: "berita",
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

describe("PostsPage", () => {
  beforeEach(() => {
    replaceMock.mockClear();
    searchParams = new URLSearchParams("");
    window.history.replaceState({}, "", "/cms/dashboard/posts");
    if (!Element.prototype.scrollIntoView) {
      Element.prototype.scrollIntoView = vi.fn() as unknown as typeof Element.prototype.scrollIntoView;
    }
    const pointerProto = Element.prototype as unknown as Record<string, unknown>;
    if (typeof pointerProto["hasPointerCapture"] !== "function") {
      pointerProto["hasPointerCapture"] = vi.fn(() => false);
    }
    if (typeof pointerProto["setPointerCapture"] !== "function") {
      pointerProto["setPointerCapture"] = vi.fn();
    }
    if (typeof pointerProto["releasePointerCapture"] !== "function") {
      pointerProto["releasePointerCapture"] = vi.fn();
    }
    vi.mocked(adminList).mockReset();
    vi.mocked(adminDelete).mockReset();
    vi.mocked(adminRestore).mockReset();
  });
  afterEach(cleanup);

  it("loads posts from the admin client and renders them", async () => {
    vi.mocked(adminList).mockResolvedValue(paginated([post]));

    render(<PostsPage />);

    await waitFor(() =>
      expect(adminList).toHaveBeenCalledWith(
        "admin/posts",
        expect.objectContaining({ page: 1 }),
        expect.any(AbortSignal),
      ),
    );
    expect((await screen.findAllByText(post.title)).length).toBeGreaterThan(0);
  });

  it("deletes a post through the right endpoint", async () => {
    vi.mocked(adminList).mockResolvedValue(paginated([post]));
    vi.mocked(adminDelete).mockResolvedValue(undefined);

    const user = userEvent.setup();
    render(<PostsPage />);

    // Desktop + mobile both render a dropdown; target the desktop table.
    const table = await screen.findByRole("table");
    const row = within(table).getByText(post.title).closest("tr");
    expect(row).not.toBeNull();
    await user.click(within(row as HTMLElement).getByRole("button"));

    const deleteButton = await screen.findByRole("menuitem", { name: /hapus/i });
    await user.click(deleteButton);

    const dialog = await screen.findByRole("dialog");
    await user.click(within(dialog).getByRole("button", { name: "Hapus" }));

    await waitFor(() => expect(adminDelete).toHaveBeenCalledWith("admin/posts", post.id));
  });

  it("renders the error state when the fetch fails", async () => {
    vi.mocked(adminList).mockRejectedValue(new Error("HTTP 500"));

    render(<PostsPage />);

    expect(await screen.findByText(/gagal memuat berita/i)).toBeInTheDocument();
  });

  it("paginates through the URL", async () => {
    vi.mocked(adminList).mockResolvedValue(paginated([post], 3));

    const user = userEvent.setup();
    render(<PostsPage />);

    expect(await screen.findByText(/halaman 1 dari 3/i)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Berikutnya" }));
    expect(replaceMock).toHaveBeenCalledWith("/cms/dashboard/posts?page=2", {
      scroll: false,
    });
  });

  it("lists trashed posts and restores them through the right endpoint", async () => {
    searchParams = new URLSearchParams("trashed=1");
    vi.mocked(adminList).mockResolvedValue(
      paginated([{ ...post, deleted_at: "2026-09-16T00:00:00.000Z" }]),
    );
    vi.mocked(adminRestore).mockResolvedValue({ ...post, deleted_at: null });

    const user = userEvent.setup();
    render(<PostsPage />);

    await waitFor(() =>
      expect(adminList).toHaveBeenCalledWith(
        "admin/posts",
        expect.objectContaining({ page: 1, trashed: "1" }),
        expect.any(AbortSignal),
      ),
    );

    const table = await screen.findByRole("table");
    const row = within(table).getByText(post.title).closest("tr");
    expect(row).not.toBeNull();
    await user.click(within(row as HTMLElement).getByRole("button", { name: /pulihkan/i }));

    await waitFor(() =>
      expect(adminRestore).toHaveBeenCalledWith("admin/posts", post.id),
    );
  });

  it("shows a trash-specific empty hint when the trash result set is empty", async () => {
    searchParams = new URLSearchParams("trashed=1");
    vi.mocked(adminList).mockResolvedValue(paginated([]));

    render(<PostsPage />);

    expect(
      (await screen.findAllByText("Berita yang dihapus akan muncul di sini")).length,
    ).toBeGreaterThan(0);
    expect(screen.queryByText("Tulis berita baru untuk memulai")).toBeNull();
  });

  it("forwards type_category from the URL to adminList", async () => {
    searchParams = new URLSearchParams("type_category=pengumuman");
    vi.mocked(adminList).mockResolvedValue(paginated([{ ...post, type_category: "pengumuman" }]));

    render(<PostsPage />);

    await waitFor(() =>
      expect(adminList).toHaveBeenCalledWith(
        "admin/posts",
        expect.objectContaining({ page: 1, type_category: "pengumuman" }),
        expect.any(AbortSignal),
      ),
    );
  });

  it("updates URL when selecting and clearing the category filter", async () => {
    searchParams = new URLSearchParams("status=draft&page=2");
    window.history.replaceState({}, "", "/cms/dashboard/posts?status=draft&page=2");
    vi.mocked(adminList).mockResolvedValue(paginated([post]));

    const user = userEvent.setup();
    const { rerender } = render(<PostsPage />);

    await screen.findByRole("table");
    await user.click(screen.getByRole("combobox", { name: "Filter kategori" }));
    await user.click(await screen.findByRole("option", { name: "Pengumuman" }));

    expect(replaceMock).toHaveBeenCalledWith(
      "/cms/dashboard/posts?status=draft&type_category=pengumuman",
      { scroll: false },
    );

    searchParams = new URLSearchParams("status=draft&type_category=pengumuman");
    window.history.replaceState({}, "", "/cms/dashboard/posts?status=draft&type_category=pengumuman");
    rerender(<PostsPage />);

    await user.click(screen.getByRole("combobox", { name: "Filter kategori" }));
    await user.click(await screen.findByRole("option", { name: "Semua Kategori" }));

    expect(replaceMock).toHaveBeenCalledWith("/cms/dashboard/posts?status=draft", {
      scroll: false,
    });
  });

  it("shows filter empty hint when only type_category is active", async () => {
    searchParams = new URLSearchParams("type_category=lelang");
    vi.mocked(adminList).mockResolvedValue(paginated([]));

    render(<PostsPage />);

    expect((await screen.findAllByText("Coba ubah filter pencarian")).length).toBeGreaterThan(0);
    expect(screen.queryByText("Tulis berita baru untuk memulai")).toBeNull();
  });

  it("renders compact non-overflowing rows with HTML-stripped excerpts and formatted category", async () => {
    const longTitle =
      "Briefing Petugas Pelayanan Terpadu Satu Pintu Pengadilan Negeri Tanah Grogot dengan Judul Sangat Panjang";
    vi.mocked(adminList).mockResolvedValue(
      paginated([
        {
          ...post,
          title: longTitle,
          excerpt: "<p>Ringkasan panjang &amp; detail</p>",
          type_category: "berita",
        },
      ]),
    );

    render(<PostsPage />);

    const table = await screen.findByRole("table");
    const titleLink = within(table).getByRole("link", { name: longTitle });
    expect(titleLink).toHaveClass("truncate");
    expect(titleLink).toHaveAttribute("title", longTitle);

    const titleCell = titleLink.closest("td");
    expect(titleCell).not.toBeNull();
    expect(titleCell).toHaveClass("max-w-0", "whitespace-normal");

    const excerptEl = within(table).getByText("Ringkasan panjang & detail");
    expect(excerptEl).toHaveClass("truncate");
    expect(within(table).queryByText(/<p>/)).toBeNull();

    expect(within(table).getByText("Berita")).toBeInTheDocument();
  });
});
