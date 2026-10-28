import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { push, adminFormRequest, adminShow } = vi.hoisted(() => ({ push: vi.fn(), adminFormRequest: vi.fn(), adminShow: vi.fn() }));
const createObjectURL = vi.fn((source: Blob) => `blob:${(source as File).name}`);
const revokeObjectURL = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));
vi.mock("@/components/cms/editor-dirty", () => ({ useFormDirty: vi.fn() }));
vi.mock("@/components/cms/media-library-browser", () => ({
  MediaLibraryBrowser: ({ open, onSelect }: { open: boolean; onSelect: (file: { id: number; url: string; original_name: string }) => void }) =>
    open ? <button type="button" onClick={() => onSelect({ id: 42, url: "/storage/media/portrait.jpg", original_name: "portrait.jpg" })}>Pilih contoh</button> : null,
}));
vi.mock("@/lib/cms-admin-client", async () => {
  const actual = await vi.importActual<typeof import("@/lib/cms-admin-client")>("@/lib/cms-admin-client");
  return { ...actual, adminFormRequest, adminShow };
});

import { ValidationError } from "@/lib/cms-admin-client";

import PersonnelProfileEditor from "./personnel-profile-editor";

afterEach(cleanup);
beforeEach(() => {
  vi.clearAllMocks();
  Object.defineProperty(window.URL, "createObjectURL", { value: createObjectURL, configurable: true, writable: true });
  Object.defineProperty(window.URL, "revokeObjectURL", { value: revokeObjectURL, configurable: true, writable: true });
});

describe("personnel profile editor", () => {
  it("submits a selected library image instead of a previously uploaded file", async () => {
    adminFormRequest.mockResolvedValue({});
    const user = userEvent.setup();
    render(<PersonnelProfileEditor />);
    await user.type(screen.getByLabelText("Nama"), "Siti");
    await user.type(screen.getByLabelText("Jabatan"), "Panitera");
    await user.type(screen.getByLabelText("Periode"), "2026");
    await user.upload(screen.getByLabelText("Foto"), new File(["photo"], "photo.jpg", { type: "image/jpeg" }));
    await user.click(screen.getByRole("button", { name: "Pilih dari Berkas" }));
    await user.click(screen.getByRole("button", { name: "Pilih contoh" }));
    expect(screen.getByRole("img", { name: "Pratinjau foto profil" })).toHaveAttribute("src", "/storage/media/portrait.jpg");
    expect(screen.getByLabelText("Foto")).not.toBeRequired();
    await user.click(screen.getByRole("button", { name: "Simpan" }));
    await waitFor(() => expect(adminFormRequest).toHaveBeenCalledTimes(1));
    const [, options] = adminFormRequest.mock.calls[0];
    expect(options.formData.get("media_file_id")).toBe("42");
    expect(options.formData.has("photo")).toBe(false);
  });

  it("replaces a library selection with a newly uploaded photo", async () => {
    adminShow.mockResolvedValue({ data: { id: 7, name: "Siti", category: "change_agent", position: "Panitera", period: "2026", sort_order: 2, is_active: true, photo_url: "/storage/old.jpg" } });
    adminFormRequest.mockResolvedValue({});
    const user = userEvent.setup();
    render(<PersonnelProfileEditor profileId={7} />);
    await screen.findByDisplayValue("Siti");
    await user.click(screen.getByRole("button", { name: "Pilih dari Berkas" }));
    await user.click(screen.getByRole("button", { name: "Pilih contoh" }));
    await user.upload(screen.getByLabelText("Foto"), new File(["photo"], "replacement.jpg", { type: "image/jpeg" }));
    await user.click(screen.getByRole("button", { name: "Simpan" }));
    await waitFor(() => expect(adminFormRequest).toHaveBeenCalledTimes(1));
    const [, options] = adminFormRequest.mock.calls[0];
    expect(options.formData.get("photo").name).toBe("replacement.jpg");
    expect(options.formData.has("media_file_id")).toBe(false);
  });

  it("groups profile details, photo and display settings in labeled sections", () => {
    render(<PersonnelProfileEditor />);

    const details = screen.getByRole("region", { name: "Data profil" });
    const photo = screen.getByRole("region", { name: "Foto profil" });
    const display = screen.getByRole("region", { name: "Pengaturan tampilan" });
    for (const name of ["Nama", "Jabatan", "Periode"]) {
      expect(within(details).getByLabelText(name)).toBeInTheDocument();
    }
    // Kategori is a native radio group named by its fieldset legend;
    // getByLabelText cannot resolve fieldset/legend association.
    const category = within(details).getByRole("group", { name: "Kategori" });
    expect(within(category).getByRole("radio", { name: "Role Model" })).toBeInTheDocument();
    expect(within(category).getByRole("radio", { name: "Agen Perubahan" })).toBeInTheDocument();
    expect(within(photo).getByLabelText("Foto")).toBeInTheDocument();
    expect(within(display).getByLabelText("Urutan")).toBeInTheDocument();
    expect(within(display).getByLabelText("Tampilkan di sidebar")).toBeInTheDocument();
  });

  it("previews an uploaded photo in a centered 3:4 cover frame", async () => {
    const user = userEvent.setup();
    render(<PersonnelProfileEditor />);

    await user.upload(screen.getByLabelText("Foto"), new File(["photo"], "photo.jpg", { type: "image/jpeg" }));
    const preview = screen.getByRole("img", { name: "Pratinjau foto profil" });
    expect(preview).toHaveClass("aspect-[3/4]", "object-cover", "object-center");
  });

  it("creates an inactive profile with its photo and explicit inactive flag", async () => {
    adminFormRequest.mockResolvedValue({});
    const user = userEvent.setup();
    render(<PersonnelProfileEditor />);
    await user.type(screen.getByLabelText("Nama"), "Siti");
    await user.type(screen.getByLabelText("Jabatan"), "Panitera");
    await user.type(screen.getByLabelText("Periode"), "2026");
    await user.upload(screen.getByLabelText("Foto"), new File(["photo"], "photo.jpg", { type: "image/jpeg" }));
    expect(screen.getByLabelText("Foto")).toHaveProperty("files.0.name", "photo.jpg");
    expect(screen.getByLabelText("Foto")).toBeRequired();
    expect(createObjectURL).toHaveBeenCalledTimes(1);
    const form = screen.getByRole("button", { name: "Simpan" }).closest("form");
    expect(form).not.toBeNull();
    fireEvent.submit(form!);
    await waitFor(() => expect(adminFormRequest).toHaveBeenCalled());
    const [path, options] = adminFormRequest.mock.calls[0];
    expect(path).toBe("admin/personnel-profiles");
    expect(options.formData.get("name")).toBe("Siti");
    expect(options.formData.get("category")).toBe("role_model");
    expect(options.formData.get("sort_order")).toBe("0");
    expect(options.formData.get("is_active")).toBe("0");
    expect(options.formData.get("photo").name).toBe("photo.jpg");
    expect(push).toHaveBeenCalledWith("/cms/dashboard/personnel-profiles");
  });

  it("loads and edits without requiring a replacement photo", async () => {
    adminShow.mockResolvedValue({ data: { id: 7, name: "Siti", category: "change_agent", position: "Panitera", period: "2026", sort_order: 2, is_active: true, photo_url: "https://media.test/photo.jpg" } });
    adminFormRequest.mockResolvedValue({});
    const user = userEvent.setup();
    render(<PersonnelProfileEditor profileId={7} />);
    await screen.findByDisplayValue("Siti");
    await user.click(screen.getByLabelText("Tampilkan di sidebar"));
    await user.click(screen.getByRole("button", { name: "Simpan" }));
    await waitFor(() => expect(adminFormRequest).toHaveBeenCalled());
    const [path, options] = adminFormRequest.mock.calls[0];
    expect(path).toBe("admin/personnel-profiles/7");
    expect(options.method).toBe("PUT");
    expect(options.formData.has("photo")).toBe(false);
    expect(options.formData.get("is_active")).toBe("0");
  });

  it("shows save errors without redirecting or losing entered values", async () => {
    adminShow.mockResolvedValue({ data: { id: 7, name: "Siti", category: "role_model", position: "Panitera", period: "2026", sort_order: 0, is_active: false, photo_url: "https://media.test/photo.jpg" } });
    adminFormRequest.mockRejectedValue(new ValidationError({
      is_active: ["Hanya satu Role Model yang boleh aktif."],
    }));
    const user = userEvent.setup();
    render(<PersonnelProfileEditor profileId={7} />);
    await screen.findByDisplayValue("Siti");
    await user.click(screen.getByRole("button", { name: "Simpan" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Hanya satu Role Model");
    expect(screen.getByLabelText("Nama")).toHaveValue("Siti");
    expect(push).not.toHaveBeenCalled();
  });

  it("shows a loading status while the profile loads", () => {
    adminShow.mockReturnValue(new Promise(() => {}));
    render(<PersonnelProfileEditor profileId={7} />);
    expect(screen.getByRole("status")).toHaveTextContent("Memuat profil...");
  });

  it("shows a load error when the profile cannot be fetched", async () => {
    adminShow.mockRejectedValue(new Error("network down"));
    render(<PersonnelProfileEditor profileId={7} />);
    expect(await screen.findByRole("alert")).toHaveTextContent("Gagal memuat profil");
  });

  it("shows the create-mode header with a live inactive badge and category guidance", () => {
    render(<PersonnelProfileEditor />);
    expect(screen.getByRole("heading", { name: "Tambah Profil" })).toBeInTheDocument();
    expect(screen.getAllByText("Tidak aktif").length).toBeGreaterThan(0);
    expect(screen.getByText(/Hanya satu Role Model boleh aktif/)).toBeInTheDocument();
  });

  it("shows the edit-mode header with the live name subtitle and active badge", async () => {
    adminShow.mockResolvedValue({ data: { id: 7, name: "Siti", category: "change_agent", position: "Panitera", period: "2026", sort_order: 2, is_active: true, photo_url: "https://media.test/photo.jpg" } });
    render(<PersonnelProfileEditor profileId={7} />);
    expect(await screen.findByRole("heading", { name: "Edit Profil" })).toBeInTheDocument();
    expect(screen.getAllByText("Siti").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Aktif").length).toBeGreaterThan(0);
  });

  it("updates the identity block live as fields change", async () => {
    const user = userEvent.setup();
    render(<PersonnelProfileEditor />);
    const identity = screen.getByRole("region", { name: "Identitas profil" });
    expect(within(identity).getByText("Nama belum diisi")).toBeInTheDocument();
    await user.type(screen.getByLabelText("Nama"), "Siti");
    expect(within(identity).getByText("Siti")).toBeInTheDocument();
    await user.type(screen.getByLabelText("Jabatan"), "Panitera");
    expect(within(identity).getByText("Panitera")).toBeInTheDocument();
    await user.type(screen.getByLabelText("Periode"), "2026");
    expect(within(identity).getByText("Periode: 2026")).toBeInTheDocument();
    expect(within(identity).getAllByText("Tidak aktif").length).toBeGreaterThan(0);
  });

  it("selects the category with native radio keyboard input and submits the chosen category", async () => {
    adminFormRequest.mockResolvedValue({});
    const user = userEvent.setup();
    render(<PersonnelProfileEditor />);
    await user.type(screen.getByLabelText("Nama"), "Siti");
    await user.type(screen.getByLabelText("Jabatan"), "Panitera");
    await user.type(screen.getByLabelText("Periode"), "2026");
    await user.upload(screen.getByLabelText("Foto"), new File(["photo"], "photo.jpg", { type: "image/jpeg" }));
    const group = screen.getByRole("group", { name: "Kategori" });
    const roleModel = within(group).getByRole("radio", { name: "Role Model" });
    expect(roleModel).toBeChecked();
    roleModel.focus();
    await user.keyboard("{ArrowDown}");
    expect(within(group).getByRole("radio", { name: "Agen Perubahan" })).toBeChecked();
    fireEvent.submit(screen.getByRole("button", { name: "Simpan" }).closest("form")!);
    await waitFor(() => expect(adminFormRequest).toHaveBeenCalled());
    expect(adminFormRequest.mock.calls[0][1].formData.get("category")).toBe("change_agent");
  });
  it("keeps the loaded category when editing without changing it", async () => {
    adminShow.mockResolvedValue({ data: { id: 7, name: "Siti", category: "change_agent", position: "Panitera", period: "2026", sort_order: 2, is_active: false, photo_url: "https://media.test/photo.jpg" } });
    adminFormRequest.mockResolvedValue({});
    const user = userEvent.setup();
    render(<PersonnelProfileEditor profileId={7} />);
    await screen.findByDisplayValue("Siti");
    await user.click(screen.getByRole("button", { name: "Simpan" }));
    await waitFor(() => expect(adminFormRequest).toHaveBeenCalled());
    expect(adminFormRequest.mock.calls[0][1].formData.get("category")).toBe("change_agent");
  });

  it("labels the photo source for uploads, library picks and the existing photo", async () => {
    const user = userEvent.setup();
    render(<PersonnelProfileEditor />);
    await user.upload(screen.getByLabelText("Foto"), new File(["photo"], "photo.jpg", { type: "image/jpeg" }));
    expect(screen.getByText("photo.jpg")).toBeInTheDocument();
    cleanup();
    render(<PersonnelProfileEditor />);
    await user.click(screen.getByRole("button", { name: "Pilih dari Berkas" }));
    await user.click(screen.getByRole("button", { name: "Pilih contoh" }));
    expect(screen.getByText("portrait.jpg")).toBeInTheDocument();
    cleanup();
    adminShow.mockResolvedValue({ data: { id: 7, name: "Siti", category: "role_model", position: "Panitera", period: "2026", sort_order: 0, is_active: false, photo_url: "/storage/old.jpg" } });
    render(<PersonnelProfileEditor profileId={7} />);
    await screen.findByDisplayValue("Siti");
    expect(screen.getByText(/Foto saat ini/)).toBeInTheDocument();
  });

  it("keeps the photo input visually hidden without overflowing width utilities", () => {
    render(<PersonnelProfileEditor />);
    const input = screen.getByLabelText("Foto");
    expect(input).toHaveAttribute("type", "file");
    expect(input).toBeRequired();
    // w-full on an absolutely-positioned sr-only box stretched it to the
    // viewport (document.scrollWidth 1828 at 1440); the hidden input must
    // carry no width utility and keep its fileInput module class.
    expect(input.className).toMatch(/fileInput/);
    expect(input.className).not.toContain("w-full");
  });

  it("collapses duplicate submit clicks into a single request", async () => {
    adminFormRequest.mockImplementation(() => new Promise(() => {}));
    const user = userEvent.setup();
    render(<PersonnelProfileEditor />);
    await user.type(screen.getByLabelText("Nama"), "Siti");
    await user.type(screen.getByLabelText("Jabatan"), "Panitera");
    await user.type(screen.getByLabelText("Periode"), "2026");
    await user.click(screen.getByRole("button", { name: "Pilih dari Berkas" }));
    await user.click(screen.getByRole("button", { name: "Pilih contoh" }));
    const save = screen.getByRole("button", { name: "Simpan" });
    await user.click(save);
    await user.click(save);
    expect(adminFormRequest).toHaveBeenCalledTimes(1);
  });

  it("announces a missing required photo and focuses the visible upload button", () => {
    render(<PersonnelProfileEditor />);
    fireEvent.invalid(screen.getByLabelText("Foto"));

    const alert = screen.getByRole("alert");
    expect(alert).toHaveTextContent("Pilih foto profil melalui Unggah Foto atau Pilih dari Berkas.");
    const upload = screen.getByRole("button", { name: "Unggah Foto" });
    expect(upload).toHaveFocus();
    expect(upload).toHaveAccessibleDescription(alert.textContent!);
    expect(adminFormRequest).not.toHaveBeenCalled();
  });

  it("clears the required photo error when a photo is uploaded or selected", async () => {
    const user = userEvent.setup();
    render(<PersonnelProfileEditor />);
    fireEvent.invalid(screen.getByLabelText("Foto"));
    await user.upload(screen.getByLabelText("Foto"), new File(["photo"], "photo.jpg", { type: "image/jpeg" }));
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();

    cleanup();
    render(<PersonnelProfileEditor />);
    fireEvent.invalid(screen.getByLabelText("Foto"));
    await user.click(screen.getByRole("button", { name: "Pilih dari Berkas" }));
    await user.click(screen.getByRole("button", { name: "Pilih contoh" }));
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("keeps keyboard navigation on visible controls after the photo actions", async () => {
    const user = userEvent.setup();
    render(<PersonnelProfileEditor />);
    screen.getByRole("button", { name: "Pilih dari Berkas" }).focus();
    await user.tab();
    expect(screen.getByRole("radio", { name: "Role Model" })).toHaveFocus();
  });
});
