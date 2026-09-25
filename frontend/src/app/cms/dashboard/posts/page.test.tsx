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
});
