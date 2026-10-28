import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { push, adminList, adminCreate, adminShow, adminUpdate, adminUploadImage, routeParams } =
  vi.hoisted(() => ({
    push: vi.fn(),
    adminList: vi.fn(),
    adminCreate: vi.fn(),
    adminShow: vi.fn(),
    adminUpdate: vi.fn(),
    adminUploadImage: vi.fn(),
    routeParams: { id: "7" },
  }));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push }),
  useParams: () => routeParams,
}));
vi.mock("@/lib/cms-admin-client", async () => {
  const actual = await vi.importActual<typeof import("@/lib/cms-admin-client")>(
    "@/lib/cms-admin-client",
  );
  return { ...actual, adminList, adminCreate, adminShow, adminUpdate, adminUploadImage };
});

import EditHomepageSlidePage from "@/app/cms/dashboard/homepage-slides/[id]/edit/page";
import { EditorDirtyProvider, useEditorDirty } from "@/components/cms/editor-dirty";
import { ValidationError } from "@/lib/cms-admin-client";

import HomepageSlideEditor from "./homepage-slide-editor";

import type { AdminHomepageSlide, AdminMediaFile } from "@/lib/cms-admin-types";

function makeSlide(overrides: Partial<AdminHomepageSlide> = {}): AdminHomepageSlide {
  return {
    id: 42,
    media_file_id: 11,
    image_alt: "Alt penulis",
    title: "Judul Awal",
    description: "Deskripsi awal",
    button_label: "Selengkapnya",
    button_url: "/tentang",
    sort_order: 4,
    is_active: true,
    image_url: "/storage/existing.jpg",
    created_at: "2026-10-26",
    updated_at: "2026-10-26",
    ...overrides,
  };
}

function makeMedia(
  id: number,
  mime: string,
  overrides: Partial<AdminMediaFile> = {},
): AdminMediaFile {
  return {
    id,
    filename: `file-${id}`,
    original_name: `file-${id}.img`,
    mime_type: mime,
    size: 1000,
    disk: "public",
    path: `file-${id}`,
    url: `/storage/file-${id}`,
    alt_text: "",
    is_favorite: false,
    deleted_at: null,
    uploaded_by: null,
    created_at: "2026-10-26",
    updated_at: "2026-10-26",
    is_image: true,
    ...overrides,
  };
}

function paginated(files: AdminMediaFile[]) {
  return {
    data: files,
    meta: { current_page: 1, last_page: 1, per_page: 24, total: files.length },
  };
}

function DirtyProbe() {
  const { isDirty } = useEditorDirty();
  return <p data-testid="dirty-probe">{String(isDirty)}</p>;
}

function renderEditor() {
  return render(
    <EditorDirtyProvider>
      <HomepageSlideEditor />
      <DirtyProbe />
    </EditorDirtyProvider>,
  );
}

function renderEditorWithId(slideId: number) {
  return render(
    <EditorDirtyProvider>
      <HomepageSlideEditor slideId={slideId} />
      <DirtyProbe />
    </EditorDirtyProvider>,
  );
}

async function loadExistingSlide(overrides: Partial<AdminHomepageSlide> = {}) {
  const slide = makeSlide(overrides);
  adminShow.mockResolvedValue({ data: slide });
  renderEditorWithId(slide.id);
  // The title lives in an input value, not a text node.
  await waitFor(() =>
    expect(screen.getByLabelText(/Judul/)).toHaveValue(slide.title),
  );
  return slide;
}

async function chooseMedia(file: AdminMediaFile) {
  vi.mocked(adminList).mockResolvedValue(paginated([file]));
  const user = userEvent.setup();
  await user.click(
    screen.getByRole("button", { name: /Pilih gambar|Ganti gambar/ }),
  );
  await screen.findByText(file.original_name);
  await user.click(screen.getByTitle(file.original_name));
  await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
}

function submitForm() {
  fireEvent.submit(screen.getByRole("form"));
}

beforeEach(() => {
  // resetAllMocks, not clearAllMocks: leftover Once-rejections from a test
  // whose submit was blocked locally must not poison the next test.
  vi.resetAllMocks();
  routeParams.id = "7";
});

afterEach(cleanup);

describe("homepage slide editor", () => {
  it("groups slide content, media and publishing controls into labeled sections", () => {
    renderEditor();

    const content = screen.getByRole("region", { name: "Konten slide" });
    const media = screen.getByRole("region", { name: "Media slide" });
    const publishing = screen.getByRole("region", { name: "Pengaturan tampilan" });
    expect(within(content).getByLabelText("Judul")).toBeInTheDocument();
    expect(within(content).getByLabelText("Deskripsi")).toBeInTheDocument();
    expect(within(media).getByRole("button", { name: "Pilih gambar" })).toBeInTheDocument();
    expect(within(media).getByLabelText("Teks alternatif gambar")).toBeInTheDocument();
    expect(within(publishing).getByLabelText("Urutan")).toBeInTheDocument();
    expect(within(publishing).getByLabelText("Aktifkan slide")).toBeInTheDocument();
  });

  it("shows inline errors for required fields and pairing without sending a request", async () => {
    renderEditor();
    const user = userEvent.setup();
    await user.type(screen.getByLabelText(/Label tombol/), "Layanan");
    submitForm();
    expect(
      await screen.findByText("Pilih gambar slide terlebih dahulu."),
    ).toBeInTheDocument();
    expect(screen.getByText("Teks alternatif wajib diisi.")).toBeInTheDocument();
    expect(screen.getByText("Judul wajib diisi.")).toBeInTheDocument();
    expect(screen.getByText("Deskripsi wajib diisi.")).toBeInTheDocument();
    expect(
      screen.getByText("URL tombol wajib diisi ketika label tombol diisi."),
    ).toBeInTheDocument();
    expect(adminCreate).not.toHaveBeenCalled();
    expect(push).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Bersihkan tombol" }));
    expect(screen.queryByText(
      "URL tombol wajib diisi ketika label tombol diisi.",
    )).not.toBeInTheDocument();
  });

  it("sends the full JSON payload with numeric media id and order, then navigates", async () => {
    adminCreate.mockResolvedValue({ data: { id: 1 } });
    renderEditor();
    const user = userEvent.setup();
    await chooseMedia(makeMedia(11, "image/jpeg", { alt_text: "Foto gedung pengadilan" }));
    expect(screen.getByLabelText(/Teks alternatif/)).toHaveValue(
      "Foto gedung pengadilan",
    );
    await user.type(screen.getByLabelText(/Teks alternatif/), " Gedung PN");
    await user.type(screen.getByLabelText(/Judul/), "Layanan Informasi");
    await user.type(screen.getByLabelText(/Deskripsi/), "Pusat informasi pengadilan.");
    await user.type(screen.getByLabelText(/Label tombol/), "Selengkapnya");
    await user.type(screen.getByLabelText(/URL tombol/), "/layanan-informasi");
    const order = screen.getByLabelText(/Urutan/);
    await user.clear(order);
    await user.type(order, "3");
    const active = screen.getByRole("checkbox", { name: /Aktifkan slide/ });
    expect(active).not.toBeChecked();
    await user.click(active);

    // The optional CTA must clear as a pair.
    await user.click(screen.getByRole("button", { name: "Bersihkan tombol" }));
    expect(screen.getByLabelText(/Label tombol/)).toHaveValue("");
    expect(screen.getByLabelText(/URL tombol/)).toHaveValue("");
    await user.type(screen.getByLabelText(/Label tombol/), "Layanan");
    await user.type(screen.getByLabelText(/URL tombol/), "/layanan-informasi");

    submitForm();
    await waitFor(() => expect(adminCreate).toHaveBeenCalledTimes(1));
    expect(adminCreate).toHaveBeenCalledWith("admin/homepage-slides", {
      media_file_id: 11,
      image_alt: "Foto gedung pengadilan Gedung PN",
      title: "Layanan Informasi",
      description: "Pusat informasi pengadilan.",
      button_label: "Layanan",
      button_url: "/layanan-informasi",
      sort_order: 3,
      is_active: true,
    });
    await waitFor(() =>
      expect(push).toHaveBeenCalledWith("/cms/dashboard/homepage-slides"),
    );
  });

  it("prefills alternative text from media but keeps later edits independent of replacement", async () => {
    renderEditor();
    const user = userEvent.setup();
    await chooseMedia(makeMedia(1, "image/jpeg", { alt_text: "Alt pertama" }));
    expect(screen.getByLabelText(/Teks alternatif/)).toHaveValue("Alt pertama");
    await user.clear(screen.getByLabelText(/Teks alternatif/));
    await user.type(screen.getByLabelText(/Teks alternatif/), "Alt kustom admin");
    await chooseMedia(makeMedia(2, "image/webp", { alt_text: "Alt pengganti" }));
    expect(screen.getByLabelText(/Teks alternatif/)).toHaveValue("Alt kustom admin");
  });

  it("rejects non-raster, trashed, and non-public media locally with an inline media error", async () => {
    renderEditor();
    await chooseMedia(makeMedia(3, "image/gif"));
    expect(
      await screen.findByText("Format gambar harus JPEG, PNG, atau WebP."),
    ).toBeInTheDocument();
    await chooseMedia(makeMedia(12, "image/svg+xml"));
    expect(screen.getByText("Format gambar harus JPEG, PNG, atau WebP.")).toBeInTheDocument();
    await chooseMedia(makeMedia(4, "image/png", { deleted_at: "2026-10-20" }));
    expect(
      await screen.findByText("Berkas berada di tempat sampah dan tidak dapat dipakai."),
    ).toBeInTheDocument();
    await chooseMedia(makeMedia(5, "image/png", { disk: "local" }));
    expect(
      await screen.findByText("Berkas harus berada di penyimpanan publik."),
    ).toBeInTheDocument();
    expect(screen.queryByRole("img")).not.toBeInTheDocument();
    expect(adminCreate).not.toHaveBeenCalled();
  });

  it("keeps every entered value after a transport failure and allows an immediate retry", async () => {
    adminCreate.mockRejectedValueOnce(new Error("Koneksi terputus"));
    adminCreate.mockResolvedValue({ data: { id: 2 } });
    renderEditor();
    const user = userEvent.setup();
    await chooseMedia(makeMedia(6, "image/png", { alt_text: "Alt peta" }));
    await user.type(screen.getByLabelText(/Judul/), "Peta Layanan");
    await user.type(screen.getByLabelText(/Deskripsi/), "Denah lokasi pengadilan.");
    await user.clear(screen.getByLabelText(/Teks alternatif/));
    await user.type(screen.getByLabelText(/Teks alternatif/), "Alt peta lain");
    submitForm();
    expect(await screen.findByRole("alert")).toHaveTextContent("Koneksi terputus");
    expect(screen.getByLabelText(/Judul/)).toHaveValue("Peta Layanan");
    expect(screen.getByLabelText(/Deskripsi/)).toHaveValue("Denah lokasi pengadilan.");
    expect(screen.getByLabelText(/Teks alternatif/)).toHaveValue("Alt peta lain");
    expect(push).not.toHaveBeenCalled();
    submitForm();
    await waitFor(() => expect(adminCreate).toHaveBeenCalledTimes(2));
    await waitFor(() =>
      expect(push).toHaveBeenCalledWith("/cms/dashboard/homepage-slides"),
    );
  });

  it("surfaces a server media rejection inline, keeps the form, and succeeds after replacing media", async () => {
    adminCreate.mockRejectedValueOnce(
      new ValidationError({
        media_file_id: [
          "Gambar animasi atau tidak dapat dipastikan statis tidak didukung.",
        ],
      }),
    );
    adminCreate.mockResolvedValue({ data: { id: 3 } });
    renderEditor();
    const user = userEvent.setup();
    await chooseMedia(makeMedia(7, "image/png", { alt_text: "Alt banner" }));
    await user.type(screen.getByLabelText(/Judul/), "Banner Pengumuman");
    await user.type(screen.getByLabelText(/Deskripsi/), "Pengumuman libur layanan.");
    submitForm();
    expect(
      await screen.findByText(
        "Gambar animasi atau tidak dapat dipastikan statis tidak didukung.",
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent("Validasi gagal");
    expect(push).not.toHaveBeenCalled();
    expect(screen.getByLabelText(/Judul/)).toHaveValue("Banner Pengumuman");
    await chooseMedia(makeMedia(8, "image/webp", { alt_text: "Alt webp statis" }));
    expect(screen.queryByText(
      "Gambar animasi atau tidak dapat dipastikan statis tidak didukung.",
    )).not.toBeInTheDocument();
    submitForm();
    await waitFor(() => expect(adminCreate).toHaveBeenCalledTimes(2));
    expect(adminCreate).toHaveBeenLastCalledWith(
      "admin/homepage-slides",
      expect.objectContaining({ media_file_id: 8 }),
    );
    await waitFor(() =>
      expect(push).toHaveBeenCalledWith("/cms/dashboard/homepage-slides"),
    );
  });

  it("collapses duplicate submits into a single in-flight request", async () => {
    adminCreate.mockImplementation(() => new Promise(() => {}));
    renderEditor();
    const user = userEvent.setup();
    await chooseMedia(makeMedia(9, "image/jpeg", { alt_text: "Alt tunggal" }));
    await user.type(screen.getByLabelText(/Judul/), "Satu Permintaan");
    await user.type(screen.getByLabelText(/Deskripsi/), "Hanya satu permintaan terkirim.");
    submitForm();
    submitForm();
    await user.click(
      await screen.findByRole("button", { name: "Menyimpan..." }),
    );
    expect(screen.getByRole("button", { name: "Menyimpan..." })).toBeDisabled();
    expect(adminCreate).toHaveBeenCalledTimes(1);
    expect(push).not.toHaveBeenCalled();
  });

  it("separates multiple server messages for the same field", async () => {
    adminCreate.mockRejectedValueOnce(new ValidationError({
      media_file_id: ["Gambar tidak dapat diperiksa.", "Pilih gambar statis lain."],
    }));
    renderEditor();
    await chooseMedia(makeMedia(13, "image/png", { alt_text: "Fixture alt" }));
    const user = userEvent.setup();
    await user.type(screen.getByLabelText(/Judul/), "Fixture notice");
    await user.type(screen.getByLabelText(/Deskripsi/), "Fixture description.");
    submitForm();

    expect(await screen.findByText(
      "Gambar tidak dapat diperiksa. Pilih gambar statis lain.",
    )).toBeInTheDocument();
    expect(push).not.toHaveBeenCalled();
  });

  it("marks the dashboard dirty guard once the form is edited", async () => {
    renderEditor();
    expect(screen.getByTestId("dirty-probe")).toHaveTextContent("false");
    await userEvent.setup().type(screen.getByLabelText(/Judul/), "Judul baru");
    await waitFor(() =>
      expect(screen.getByTestId("dirty-probe")).toHaveTextContent("true"),
    );
  });

  it("loads an existing slide without premature fetches and updates via PUT that omits unchanged media", async () => {
    adminUpdate.mockResolvedValue({ data: makeSlide() });
    const slide = await loadExistingSlide();

    expect(adminShow).toHaveBeenCalledTimes(1);
    expect(adminShow).toHaveBeenCalledWith("admin/homepage-slides", slide.id);
    expect(adminList).not.toHaveBeenCalled();
    expect(adminCreate).not.toHaveBeenCalled();
    expect(adminUpdate).not.toHaveBeenCalled();
    // The loaded record is not reported as edited before the admin types.
    expect(screen.getByTestId("dirty-probe")).toHaveTextContent("false");
    // The persisted image renders through its stored URL without faking a
    // media file object.
    expect(screen.getByRole("img")).toBeInTheDocument();
    expect(screen.getByLabelText(/Teks alternatif/)).toHaveValue("Alt penulis");
    expect(screen.getByLabelText(/Label tombol/)).toHaveValue("Selengkapnya");
    expect(screen.getByLabelText(/URL tombol/)).toHaveValue("/tentang");
    expect(screen.getByRole("checkbox", { name: /Aktifkan slide/ })).toBeChecked();

    const user = userEvent.setup();
    const title = screen.getByLabelText(/Judul/);
    await user.clear(title);
    await user.type(title, "Judul Diubah");
    await user.click(screen.getByRole("button", { name: "Bersihkan tombol" }));
    await user.type(screen.getByLabelText(/Label tombol/), "Layanan");
    await user.type(screen.getByLabelText(/URL tombol/), "/layanan");
    const order = screen.getByLabelText(/Urutan/);
    await user.clear(order);
    await user.type(order, "9");
    await user.click(screen.getByRole("checkbox", { name: /Aktifkan slide/ }));

    submitForm();
    await waitFor(() => expect(adminUpdate).toHaveBeenCalledTimes(1));
    expect(adminUpdate).toHaveBeenCalledWith(
      "admin/homepage-slides",
      slide.id,
      {
        image_alt: "Alt penulis",
        title: "Judul Diubah",
        description: "Deskripsi awal",
        button_label: "Layanan",
        button_url: "/layanan",
        sort_order: 9,
        is_active: false,
      },
    );
    const payload = vi.mocked(adminUpdate).mock.calls[0][2] as Record<string, unknown>;
    // The unchanged media id must be absent: resending it would re-validate a
    // possibly trashed media row and block permitted text repairs.
    expect(Object.keys(payload)).not.toContain("media_file_id");
    await waitFor(() =>
      expect(push).toHaveBeenCalledWith("/cms/dashboard/homepage-slides"),
    );
  });

  it("keeps the loaded author alternative text when media is replaced before any edit", async () => {
    adminUpdate.mockResolvedValue({ data: makeSlide() });
    const slide = await loadExistingSlide();
    const user = userEvent.setup();

    await chooseMedia(makeMedia(12, "image/webp", { alt_text: "Alt pengganti" }));
    expect(screen.getByLabelText(/Teks alternatif/)).toHaveValue("Alt penulis");

    submitForm();
    await waitFor(() => expect(adminUpdate).toHaveBeenCalledTimes(1));
    expect(adminUpdate).toHaveBeenCalledWith(
      "admin/homepage-slides",
      slide.id,
      expect.objectContaining({ media_file_id: 12, image_alt: "Alt penulis" }),
    );
  });

  it("disables the form after a failed load so no stale or empty values are saved", async () => {
    adminShow.mockRejectedValueOnce(new Error("offline"));
    renderEditorWithId(42);

    expect(
      await screen.findByRole("alert"),
    ).toHaveTextContent("Gagal memuat slide.");
    expect(screen.queryByRole("form")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Simpan" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Ganti gambar/ })).not.toBeInTheDocument();
    expect(adminUpdate).not.toHaveBeenCalled();
    expect(adminCreate).not.toHaveBeenCalled();
    expect(screen.getByTestId("dirty-probe")).toHaveTextContent("false");
  });

  it("repairs a missing image: keeps text edits, retains the form on activation 422, then succeeds with a replacement", async () => {
    adminUpdate
      .mockRejectedValueOnce(
        new ValidationError({
          media_file_id: ["Slide aktif wajib memiliki gambar."],
        }),
      )
      .mockResolvedValue({ data: makeSlide() });
    const slide = await loadExistingSlide({
      id: 43,
      media_file_id: null,
      image_url: null,
      image_alt: "",
      is_active: false,
      button_label: null,
      button_url: null,
    });
    const user = userEvent.setup();

    // A missing image is stated honestly; no preview and no fabricated file.
    expect(screen.getByText(/Gambar tidak tersedia/)).toBeInTheDocument();
    expect(screen.queryByRole("img")).not.toBeInTheDocument();

    await user.type(screen.getByLabelText(/Judul/), " Perbaikan");
    await user.type(screen.getByLabelText(/Teks alternatif/), "Alt sementara");
    await user.click(screen.getByRole("checkbox", { name: /Aktifkan slide/ }));
    submitForm();

    expect(
      await screen.findByText("Slide aktif wajib memiliki gambar."),
    ).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent("Validasi gagal");
    expect(push).not.toHaveBeenCalled();
    expect(screen.getByLabelText(/Judul/)).toHaveValue("Judul Awal Perbaikan");
    expect(screen.getByLabelText(/Teks alternatif/)).toHaveValue("Alt sementara");
    expect(screen.getByRole("checkbox", { name: /Aktifkan slide/ })).toBeChecked();

    await chooseMedia(makeMedia(21, "image/png", { alt_text: "Alt perbaikan" }));
    // Edit mode never steals the author alt from the replacement media.
    expect(screen.getByLabelText(/Teks alternatif/)).toHaveValue("Alt sementara");
    await user.clear(screen.getByLabelText(/Teks alternatif/));
    await user.type(screen.getByLabelText(/Teks alternatif/), "Alt perbaikan");

    submitForm();
    await waitFor(() => expect(adminUpdate).toHaveBeenCalledTimes(2));
    expect(adminUpdate).toHaveBeenLastCalledWith(
      "admin/homepage-slides",
      slide.id,
      expect.objectContaining({
        media_file_id: 21,
        image_alt: "Alt perbaikan",
        title: "Judul Awal Perbaikan",
        is_active: true,
      }),
    );
    expect(screen.getByRole("img")).toBeInTheDocument();
    await waitFor(() =>
      expect(push).toHaveBeenCalledWith("/cms/dashboard/homepage-slides"),
    );
  });

  it("reports a broken persisted preview honestly and keeps text edits and deactivation possible", async () => {
    adminUpdate.mockResolvedValue({ data: makeSlide() });
    await loadExistingSlide({ image_url: "/storage/bergerak-rusak.jpg" });

    // The persisted URL exists but its bytes fail: the preview must report
    // the missing image honestly instead of showing a broken frame.
    fireEvent.error(screen.getByRole("img"));
    expect(await screen.findByText(/Gambar tidak tersedia/)).toBeInTheDocument();
    expect(screen.queryByRole("img")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Ganti gambar/ })).toBeInTheDocument();

    // Text repair and deactivation stay possible without a replacement.
    const user = userEvent.setup();
    await user.type(screen.getByLabelText(/Judul/), " Teks tetap");
    await user.click(screen.getByRole("checkbox", { name: /Aktifkan slide/ }));
    submitForm();
    await waitFor(() => expect(adminUpdate).toHaveBeenCalledTimes(1));
    const payload = vi.mocked(adminUpdate).mock.calls[0][2] as Record<string, unknown>;
    expect(Object.keys(payload)).not.toContain("media_file_id");
    expect(payload).toMatchObject({
      title: "Judul Awal Teks tetap",
      is_active: false,
    });
  });

  it("recovers a failed preview when the same media id returns repaired, saving with its id", async () => {
    adminUpdate.mockResolvedValue({ data: makeSlide() });
    await loadExistingSlide({ media_file_id: 11, image_url: "/storage/file-11.jpg" });

    fireEvent.error(screen.getByRole("img"));
    expect(await screen.findByText(/Gambar tidak tersedia/)).toBeInTheDocument();
    expect(screen.queryByRole("img")).not.toBeInTheDocument();

    // Real picker object only: the repaired bytes keep the same media id.
    await chooseMedia(makeMedia(11, "image/jpeg", { url: "/storage/file-11.jpg" }));
    expect(screen.queryByText(/Gambar tidak tersedia/)).not.toBeInTheDocument();
    expect(screen.getByRole("img")).toBeInTheDocument();

    submitForm();
    await waitFor(() => expect(adminUpdate).toHaveBeenCalledTimes(1));
    expect(adminUpdate).toHaveBeenLastCalledWith(
      "admin/homepage-slides",
      42,
      expect.objectContaining({ media_file_id: 11, title: "Judul Awal" }),
    );
  });

  it("retains every loaded and edited value after a transport failure and allows an immediate retry", async () => {
    adminUpdate
      .mockRejectedValueOnce(new Error("Koneksi terputus"))
      .mockResolvedValue({ data: makeSlide() });
    const slide = await loadExistingSlide({ id: 44 });
    const user = userEvent.setup();
    await user.type(
      screen.getByLabelText(/Deskripsi/),
      " Tambahan setelah muat.",
    );

    submitForm();
    expect(await screen.findByRole("alert")).toHaveTextContent("Koneksi terputus");
    expect(push).not.toHaveBeenCalled();
    expect(screen.getByLabelText(/Judul/)).toHaveValue("Judul Awal");
    expect(screen.getByLabelText(/Deskripsi/)).toHaveValue(
      "Deskripsi awal Tambahan setelah muat.",
    );

    submitForm();
    await waitFor(() => expect(adminUpdate).toHaveBeenCalledTimes(2));
    await waitFor(() =>
      expect(push).toHaveBeenCalledWith("/cms/dashboard/homepage-slides"),
    );
  });

  it("rejects an order above the signed 32-bit integer limit without saving", async () => {
    renderEditor();
    const user = userEvent.setup();
    await chooseMedia(makeMedia(14, "image/jpeg", { alt_text: "Alt urutan" }));
    await user.type(screen.getByLabelText(/Judul/), "Urutan Batas");
    await user.type(screen.getByLabelText(/Deskripsi/), "Uji batas urutan.");
    const order = screen.getByLabelText(/Urutan/);
    await user.clear(order);
    await user.type(order, "2147483648");

    submitForm();
    expect(
      await screen.findByText("Urutan maksimal 2147483647."),
    ).toBeInTheDocument();
    expect(adminCreate).not.toHaveBeenCalled();
    expect(adminUpdate).not.toHaveBeenCalled();
    expect(push).not.toHaveBeenCalled();
  });
});

describe("homepage slide edit route", () => {
  function renderEditPage() {
    return render(
      <EditorDirtyProvider>
        <EditHomepageSlidePage />
        <DirtyProbe />
      </EditorDirtyProvider>,
    );
  }

  afterEach(cleanup);

  it("renders an accessible error for invalid route ids without loading or saving", async () => {
    for (const invalid of ["abc", "0", "2.5"]) {
      routeParams.id = invalid;
      const { unmount } = renderEditPage();

      expect(await screen.findByRole("alert")).toHaveTextContent(
        "ID slide tidak valid.",
      );
      expect(screen.queryByRole("form")).not.toBeInTheDocument();
      expect(adminShow).not.toHaveBeenCalled();
      expect(adminUpdate).not.toHaveBeenCalled();
      unmount();
    }
  });

  it("loads the right slide when the route id changes between records", async () => {
    adminShow.mockImplementation((_resource: string, id: number) =>
      Promise.resolve({
        data: makeSlide({
          id,
          title: `Slide ${id}`,
          media_file_id: 11,
        }),
      }),
    );

    routeParams.id = "7";
    const { rerender } = renderEditPage();
    await waitFor(() =>
      expect(screen.getByLabelText(/Judul/)).toHaveValue("Slide 7"),
    );
    expect(adminShow).toHaveBeenCalledWith("admin/homepage-slides", 7);
    expect(screen.getByTestId("dirty-probe")).toHaveTextContent("false");

    routeParams.id = "8";
    rerender(
      <EditorDirtyProvider>
        <EditHomepageSlidePage />
        <DirtyProbe />
      </EditorDirtyProvider>,
    );

    await waitFor(() =>
      expect(screen.getByLabelText(/Judul/)).toHaveValue("Slide 8"),
    );
    expect(adminShow).toHaveBeenCalledWith("admin/homepage-slides", 8);
    // The guarded dirty state resets with the freshly loaded record.
    expect(screen.getByTestId("dirty-probe")).toHaveTextContent("false");
    expect(adminUpdate).not.toHaveBeenCalled();
  });

  it("uploads a picked image file and selects it for the slide", async () => {
    const uploaded = makeMedia(99, "image/jpeg", { original_name: "slide-upload.jpg" });
    adminUploadImage.mockResolvedValue({ data: uploaded });
    adminCreate.mockResolvedValue({ data: { id: 1 } });
    renderEditor();
    const user = userEvent.setup();
    await user.upload(
      screen.getByLabelText("Foto unggahan"),
      new File(["slide"], "slide-upload.jpg", { type: "image/jpeg" }),
    );
    await waitFor(() => expect(adminUploadImage).toHaveBeenCalledTimes(1));
    expect(adminUploadImage.mock.calls[0][0].name).toBe("slide-upload.jpg");
    await screen.findByText("slide-upload.jpg");
    await user.type(screen.getByLabelText(/Teks alternatif/), "Alt slide unggahan");
    await user.type(screen.getByLabelText(/Judul/), "Layanan");
    await user.type(screen.getByLabelText(/Deskripsi/), "Deskripsi slide.");
    submitForm();
    await waitFor(() => expect(adminCreate).toHaveBeenCalledTimes(1));
    expect(adminCreate.mock.calls[0][1].media_file_id).toBe(99);
  });

  it("rejects a non-image upload locally without calling the API", async () => {
    renderEditor();
    const input = screen.getByLabelText("Foto unggahan");
    // user-event honours the accept filter, so a programmatic change (drop
    // path, paste-to-file) is how a wrong MIME can still reach the handler.
    Object.defineProperty(input, "files", {
      value: [new File(["gif"], "anim.gif", { type: "image/gif" })],
      configurable: true,
    });
    fireEvent.change(input);
    expect(
      await screen.findByText("Format gambar harus JPEG, PNG, atau WebP."),
    ).toBeInTheDocument();
    expect(adminUploadImage).not.toHaveBeenCalled();
  });

  it("surfaces an upload failure and recovers on retry", async () => {
    const uploaded = makeMedia(99, "image/jpeg", { original_name: "slide-upload.jpg" });
    adminUploadImage
      .mockRejectedValueOnce(new Error("boom"))
      .mockResolvedValueOnce({ data: uploaded });
    renderEditor();
    const user = userEvent.setup();
    const input = screen.getByLabelText("Foto unggahan");
    await user.upload(input, new File(["a"], "first.jpg", { type: "image/jpeg" }));
    expect(
      await screen.findByText("Gagal mengunggah gambar. Pastikan berkas gambar valid."),
    ).toBeInTheDocument();
    await user.upload(input, new File(["b"], "slide-upload.jpg", { type: "image/jpeg" }));
    await screen.findByText("slide-upload.jpg");
    expect(
      screen.queryByText("Gagal mengunggah gambar. Pastikan berkas gambar valid."),
    ).not.toBeInTheDocument();
  });
});
