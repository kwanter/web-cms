import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  searchQuery: "",
  replace: vi.fn(),
  adminDelete: vi.fn(),
  adminDuplicate: vi.fn(),
  adminRestore: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(mocks.searchQuery),
  usePathname: () => "/cms/dashboard/homepage-slides",
  useRouter: () => ({ replace: mocks.replace, push: vi.fn() }),
}));

vi.mock("@/lib/cms-admin-client", () => ({
  adminList: vi.fn(),
  adminRequest: vi.fn(),
  adminUpdateSettings: vi.fn(),
  resolveAdminAssetUrl: (path: string | null) =>
    path ? `http://cms.test${path}` : null,
  adminDelete: mocks.adminDelete,
  adminDuplicate: mocks.adminDuplicate,
  adminRestore: mocks.adminRestore,
}));

import { adminList, adminRequest } from "@/lib/cms-admin-client";

import HomepageSlidesPage from "./page";

import type { AdminHomepageSlide, AdminPaginatedResponse } from "@/lib/cms-admin-types";


const slideMeta = (total: number, lastPage: number, currentPage = 1) => ({
  total,
  current_page: currentPage,
  last_page: lastPage,
  per_page: 15,
});

const slideWithImage: AdminHomepageSlide = {
  id: 7,
  media_file_id: 3,
  image_alt: "Foto kegiatan pembukaan",
  title: "Slide Pembuka",
  description: "Deskripsi slide pembuka",
  button_label: "Selengkapnya",
  button_url: "/tentang",
  sort_order: 1,
  is_active: true,
  image_url: "/storage/slides/pembuka.jpg",
  created_at: "2026-10-01T00:00:00.000000Z",
  updated_at: "2026-10-01T00:00:00.000000Z",
};

const slideWithoutImage: AdminHomepageSlide = {
  id: 8,
  media_file_id: null,
  image_alt: "",
  title:
    "Judul slide yang sangat panjang sekali hingga berpotensi meluber keluar dari kolom tabel ketika tidak dibungkus dengan benar",
  description: "",
  button_label: null,
  button_url: null,
  sort_order: 2,
  is_active: false,
  image_url: null,
  created_at: "2026-10-02T00:00:00.000000Z",
  updated_at: "2026-10-02T00:00:00.000000Z",
};

afterEach(cleanup);

beforeEach(() => {
  vi.clearAllMocks();
  mocks.searchQuery = "";
  mocks.replace.mockReset();
  vi.mocked(adminRequest).mockResolvedValue({
    homepage_slider: [
      { key: "homepage_slider_autoplay", value: "false", is_public: true },
      { key: "homepage_slider_interval_ms", value: "6000", is_public: true },
    ],
  });
  vi.mocked(adminList).mockResolvedValue({
    data: [slideWithImage],
    meta: slideMeta(1, 1),
  } as AdminPaginatedResponse<AdminHomepageSlide>);
});

it("renders paginated rows with thumbnail, title, order, and active status", async () => {
  vi.mocked(adminList).mockResolvedValue({
    data: [slideWithImage, slideWithoutImage],
    meta: slideMeta(2, 1),
  } as AdminPaginatedResponse<AdminHomepageSlide>);

  render(<HomepageSlidesPage />);

  expect(
    await screen.findByRole("heading", { name: "Slider Beranda" }),
  ).toBeInTheDocument();
  expect(
    screen.getByRole("link", { name: "Tambah Slide" }),
  ).toHaveAttribute("href", "/cms/dashboard/homepage-slides/new");
  expect(adminList).toHaveBeenCalledWith(
    "admin/homepage-slides",
    { page: 1 },
    expect.any(AbortSignal),
  );

  const image = screen.getByRole("img", { name: "Foto kegiatan pembukaan" });
  expect(image).toHaveAttribute("src", "http://cms.test/storage/slides/pembuka.jpg");

  // A missing image is stated honestly, never faked with a placeholder file.
  expect(screen.getByText("Gambar tidak tersedia")).toBeInTheDocument();
  expect(screen.getAllByRole("img")).toHaveLength(1);

  const activeRow = screen.getByText("Slide Pembuka").closest("tr");
  expect(activeRow).not.toBeNull();
  expect(within(activeRow!).getByText("Aktif")).toBeInTheDocument();
  expect(within(activeRow!).getByText("1")).toBeInTheDocument();

  const inactiveRow = screen.getByText(slideWithoutImage.title).closest("tr");
  expect(inactiveRow).not.toBeNull();
  expect(within(inactiveRow!).getByText("Nonaktif")).toBeInTheDocument();
  expect(within(inactiveRow!).getByText("2")).toBeInTheDocument();

  // Long titles wrap inside the table instead of stretching the viewport.
  expect(screen.getByText(slideWithoutImage.title)).toHaveClass("break-words");
});

it("offers an accessible edit link and delete button on every row", async () => {
  vi.mocked(adminList).mockResolvedValue({
    data: [slideWithImage, slideWithoutImage],
    meta: slideMeta(2, 1),
  } as AdminPaginatedResponse<AdminHomepageSlide>);

  render(<HomepageSlidesPage />);

  expect(await screen.findByText("Slide Pembuka")).toBeInTheDocument();

  const editActive = screen.getByRole("link", { name: "Edit Slide Pembuka" });
  expect(editActive).toHaveAttribute(
    "href",
    "/cms/dashboard/homepage-slides/7/edit",
  );
  expect(
    screen.getByRole("button", { name: "Hapus Slide Pembuka" }),
  ).toBeInTheDocument();

  const editInactive = screen.getByRole("link", {
    name: new RegExp(`^Edit ${slideWithoutImage.title}$`),
  });
  expect(editInactive).toHaveAttribute(
    "href",
    "/cms/dashboard/homepage-slides/8/edit",
  );
  expect(
    screen.getByRole("button", { name: `Hapus ${slideWithoutImage.title}` }),
  ).toBeInTheDocument();
});

it("cancels deletion without any API call and explains that media stays saved", async () => {
  render(<HomepageSlidesPage />);
  const user = userEvent.setup();
  await screen.findByText("Slide Pembuka");

  await user.click(screen.getByRole("button", { name: "Hapus Slide Pembuka" }));

  const dialog = screen.getByRole("dialog");
  expect(within(dialog).getByText("Hapus Slide")).toBeInTheDocument();
  expect(within(dialog).getByText(/tetap tersimpan/)).toBeInTheDocument();

  await user.click(within(dialog).getByRole("button", { name: "Batal" }));

  await waitFor(() =>
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
  );
  expect(mocks.adminDelete).not.toHaveBeenCalled();
  expect(adminList).toHaveBeenCalledTimes(1);
});

it("keeps the dialog open with a visible retry error when deletion fails, then succeeds on retry", async () => {
  mocks.adminDelete.mockRejectedValueOnce(new Error("Hapus gagal"));
  render(<HomepageSlidesPage />);
  const user = userEvent.setup();
  await screen.findByText("Slide Pembuka");

  await user.click(screen.getByRole("button", { name: "Hapus Slide Pembuka" }));
  const dialog = screen.getByRole("dialog");
  await user.click(
    within(dialog).getByRole("button", { name: "Hapus" }),
  );

  expect(
    await within(dialog).findByText("Gagal menghapus slide. Coba lagi."),
  ).toBeInTheDocument();
  expect(within(dialog).getByText("Hapus Slide")).toBeInTheDocument();
  expect(mocks.adminDelete).toHaveBeenCalledTimes(1);
  expect(adminList).toHaveBeenCalledTimes(1);

  mocks.adminDelete.mockResolvedValueOnce(undefined);
  await user.click(
    within(screen.getByRole("dialog")).getByRole("button", {
      name: "Hapus",
    }),
  );

  await waitFor(() =>
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
  );
  expect(mocks.adminDelete).toHaveBeenCalledTimes(2);
  await waitFor(() => expect(adminList).toHaveBeenCalledTimes(2));
  expect(await screen.findByText("Slide Pembuka")).toBeInTheDocument();
  expect(screen.queryByText("Gagal menghapus slide. Coba lagi.")).not.toBeInTheDocument();
});

it("refetches rows after deletion and clamps the page back into range", async () => {
  mocks.searchQuery = "page=2";
  vi.mocked(adminList)
    .mockResolvedValueOnce({
      data: [{ ...slideWithImage, id: 16, title: "Slide Terakhir" }],
      meta: slideMeta(16, 2, 2),
    } as AdminPaginatedResponse<AdminHomepageSlide>)
    .mockResolvedValueOnce({
      data: [],
      meta: slideMeta(15, 1, 1),
    } as AdminPaginatedResponse<AdminHomepageSlide>)
    .mockResolvedValue({
      data: [slideWithImage],
      meta: slideMeta(15, 1, 1),
    } as AdminPaginatedResponse<AdminHomepageSlide>);

  const { rerender } = render(<HomepageSlidesPage />);
  mocks.replace.mockImplementation((url: string) => {
    mocks.searchQuery = url.split("?")[1] ?? "";
    rerender(<HomepageSlidesPage />);
  });

  expect(await screen.findByText("Slide Terakhir")).toBeInTheDocument();

  const user = userEvent.setup();
  await user.click(screen.getByRole("button", { name: "Hapus Slide Terakhir" }));
  await user.click(
    within(screen.getByRole("dialog")).getByRole("button", {
      name: "Hapus",
    }),
  );

  await waitFor(() => {
    expect(mocks.replace).toHaveBeenCalledWith(
      "/cms/dashboard/homepage-slides",
      { scroll: false },
    );
  });
  expect(await screen.findByText("Slide Pembuka")).toBeInTheDocument();
  expect(adminList).toHaveBeenLastCalledWith(
    "admin/homepage-slides",
    { page: 1 },
    expect.any(AbortSignal),
  );
  await waitFor(() =>
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
  );
});

it("shows a loading state before rows arrive without claiming an empty list", async () => {
  vi.mocked(adminList).mockImplementation(() => new Promise(() => {}));

  render(<HomepageSlidesPage />);

  await waitFor(() => expect(screen.getByRole("switch")).toBeEnabled());
  expect(screen.getByRole("status")).toHaveTextContent("Memuat slide...");
  expect(screen.queryByText("Tidak ada slide ditemukan.")).not.toBeInTheDocument();
});

it("shows an empty state that still offers the create action", async () => {
  vi.mocked(adminList).mockResolvedValue({
    data: [],
    meta: slideMeta(0, 1),
  } as AdminPaginatedResponse<AdminHomepageSlide>);

  render(<HomepageSlidesPage />);

  expect(await screen.findByText("Tidak ada slide ditemukan.")).toBeInTheDocument();
  expect(
    screen.getByRole("link", { name: "Tambah Slide" }),
  ).toHaveAttribute("href", "/cms/dashboard/homepage-slides/new");
});

it("shows load errors with a retry action that recovers real rows", async () => {
  const user = userEvent.setup();
  vi.mocked(adminList)
    .mockRejectedValueOnce(new Error("Server unavailable"))
    .mockResolvedValueOnce({
      data: [slideWithImage],
      meta: slideMeta(1, 1),
    } as AdminPaginatedResponse<AdminHomepageSlide>);

  render(<HomepageSlidesPage />);

  expect(await screen.findByRole("alert")).toHaveTextContent("Server unavailable");
  expect(screen.queryByText("Tidak ada slide ditemukan.")).not.toBeInTheDocument();

  await user.click(screen.getByRole("button", { name: "Coba lagi" }));

  expect(await screen.findByText("Slide Pembuka")).toBeInTheDocument();
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
});

it("moves to page 2 through the URL and loads the next rows", async () => {
  const user = userEvent.setup();
  vi.mocked(adminList)
    .mockResolvedValueOnce({
      data: [slideWithImage],
      meta: slideMeta(2, 2),
    } as AdminPaginatedResponse<AdminHomepageSlide>)
    .mockResolvedValueOnce({
      data: [{ ...slideWithImage, id: 9, title: "Slide Halaman Dua", sort_order: 2 }],
      meta: slideMeta(2, 2, 2),
    } as AdminPaginatedResponse<AdminHomepageSlide>);

  const { rerender } = render(<HomepageSlidesPage />);
  // Simulate the browser URL actually changing after router.replace.
  mocks.replace.mockImplementation((url: string) => {
    mocks.searchQuery = url.split("?")[1] ?? "";
    rerender(<HomepageSlidesPage />);
  });

  expect(await screen.findByText("Slide Pembuka")).toBeInTheDocument();

  await user.click(screen.getByRole("button", { name: "Berikutnya" }));

  await waitFor(() => {
    expect(mocks.replace).toHaveBeenCalledWith(
      "/cms/dashboard/homepage-slides?page=2",
      { scroll: false },
    );
  });
  expect(await screen.findByText("Slide Halaman Dua")).toBeInTheDocument();
  expect(adminList).toHaveBeenLastCalledWith(
    "admin/homepage-slides",
    { page: 2 },
    expect.any(AbortSignal),
  );
});
