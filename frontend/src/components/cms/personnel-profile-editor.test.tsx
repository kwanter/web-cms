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
    for (const name of ["Kategori", "Nama", "Jabatan", "Periode"]) {
      expect(within(details).getByLabelText(name)).toBeInTheDocument();
    }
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
});
