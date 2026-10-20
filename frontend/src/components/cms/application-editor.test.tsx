import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const pushMock = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: pushMock, replace: vi.fn() }),
}));

vi.mock("@/lib/cms-admin-client", async () => {
  const actual = await vi.importActual<typeof import("@/lib/cms-admin-client")>(
    "@/lib/cms-admin-client",
  );
  return {
    ...actual,
    adminCreate: vi.fn(),
    adminFormRequest: vi.fn(),
    adminShow: vi.fn(),
    adminUpdate: vi.fn(),
  };
});

import {
  adminCreate,
  adminFormRequest,
  adminShow,
  adminUpdate,
} from "@/lib/cms-admin-client";

import ApplicationEditor from "./application-editor";

import type { AdminApplication } from "@/lib/cms-admin-types";

const application: AdminApplication = {
  id: 11,
  name: "Layanan E-Court",
  slug: "layanan-e-court",
  description: "Pendaftaran perkara secara daring",
  url_link: "https://ecourt.example.test",
  icon_path: null,
  banner_path: null,
  category: "layanan",
  location: "homepage",
  is_active: true,
  created_at: "2026-08-01T00:00:00.000Z",
  updated_at: "2026-08-01T00:00:00.000Z",
};

describe("ApplicationEditor", () => {
  beforeEach(() => {
    pushMock.mockClear();
    vi.mocked(adminCreate).mockReset();
    vi.mocked(adminShow).mockReset();
    vi.mocked(adminUpdate).mockReset();
  });
  afterEach(cleanup);

  it("edit mode: loads the application and renders a loaded value in its input", async () => {
    vi.mocked(adminShow).mockResolvedValue({ data: application });

    render(<ApplicationEditor applicationId={application.id} />);

    await waitFor(() =>
      expect(adminShow).toHaveBeenCalledWith("admin/applications", application.id),
    );
    expect(await screen.findByLabelText("Nama Aplikasi")).toHaveValue(
      "Layanan E-Court",
    );
  });

  it("edit mode: submitting an unchanged form updates the record and redirects", async () => {
    vi.mocked(adminShow).mockResolvedValue({ data: application });
    vi.mocked(adminUpdate).mockResolvedValue({ data: application });

    const user = userEvent.setup();
    render(<ApplicationEditor applicationId={application.id} />);

    await screen.findByLabelText("Nama Aplikasi");
    await user.click(screen.getByRole("button", { name: "Simpan" }));

    await waitFor(() =>
      expect(adminUpdate).toHaveBeenCalledWith(
        "admin/applications",
        application.id,
        {
          name: "Layanan E-Court",
          slug: "layanan-e-court",
          description: "Pendaftaran perkara secara daring",
          url_link: "https://ecourt.example.test",
          category: "layanan",
          location: "homepage",
          is_active: true,
        },
      ),
    );
    expect(pushMock).toHaveBeenCalledWith("/cms/dashboard/applications");
  });

  it("create mode: submitting creates the record and redirects", async () => {
    vi.mocked(adminCreate).mockResolvedValue({ data: application });

    const user = userEvent.setup();
    render(<ApplicationEditor />);

    await user.click(screen.getByRole("button", { name: "Simpan" }));

    await waitFor(() =>
      expect(adminCreate).toHaveBeenCalledWith("admin/applications", {
        name: "",
        slug: "",
        description: "",
        url_link: "",
        category: "layanan",
        location: "homepage",
        is_active: true,
      }),
    );
    expect(pushMock).toHaveBeenCalledWith("/cms/dashboard/applications");
  });
});

describe("ApplicationEditor banner preview lifetime", () => {
  let createObjectURL: ReturnType<typeof vi.fn>;
  let revokeObjectURL: ReturnType<typeof vi.fn>;
  let minted = 0;

  function localBannerFile(name: string) {
    return new File(["banner-bytes"], name, { type: "image/png" });
  }

  beforeEach(() => {
    pushMock.mockClear();
    vi.mocked(adminCreate).mockReset();
    vi.mocked(adminFormRequest).mockReset();
    vi.mocked(adminShow).mockReset();
    vi.mocked(adminUpdate).mockReset();
    minted = 0;
    createObjectURL = vi.fn(() => {
      minted += 1;
      return `blob:banner-${minted}`;
    });
    revokeObjectURL = vi.fn();
    Object.defineProperty(window.URL, "createObjectURL", {
      value: createObjectURL,
      configurable: true,
      writable: true,
    });
    Object.defineProperty(window.URL, "revokeObjectURL", {
      value: revokeObjectURL,
      configurable: true,
      writable: true,
    });
  });
  afterEach(cleanup);

  it("previews the selected banner from exactly one minted URL, with no URL minted during render", async () => {
    const user = userEvent.setup();
    render(<ApplicationEditor />);

    await user.upload(screen.getByLabelText("Upload Banner"), localBannerFile("first.png"));

    expect(createObjectURL).toHaveBeenCalledTimes(1);
    expect(await screen.findByAltText("Banner preview")).toHaveAttribute(
      "src",
      "blob:banner-1",
    );
  });

  it("replacing the selected banner revokes the previous local URL", async () => {
    const user = userEvent.setup();
    render(<ApplicationEditor />);

    const input = screen.getByLabelText("Upload Banner");
    await user.upload(input, localBannerFile("first.png"));
    await user.upload(input, localBannerFile("second.png"));

    expect(revokeObjectURL).toHaveBeenCalledWith("blob:banner-1");
    expect(await screen.findByAltText("Banner preview")).toHaveAttribute(
      "src",
      "blob:banner-2",
    );
  });

  it("removing the banner revokes the local URL", async () => {
    const user = userEvent.setup();
    render(<ApplicationEditor />);

    await user.upload(screen.getByLabelText("Upload Banner"), localBannerFile("first.png"));
    await user.click(screen.getByRole("button", { name: "Hapus Banner" }));

    expect(revokeObjectURL).toHaveBeenCalledWith("blob:banner-1");
    expect(screen.queryByAltText("Banner preview")).not.toBeInTheDocument();
  });

  it("unmounting the editor revokes a still-displayed local URL", async () => {
    const user = userEvent.setup();
    const { unmount } = render(<ApplicationEditor />);

    await user.upload(screen.getByLabelText("Upload Banner"), localBannerFile("first.png"));
    unmount();

    expect(revokeObjectURL).toHaveBeenCalledWith("blob:banner-1");
  });

  it("still submits the selected banner as form data with the form fields", async () => {
    vi.mocked(adminCreate).mockResolvedValue({ data: application });
    vi.mocked(adminFormRequest).mockResolvedValue({ data: application });

    const user = userEvent.setup();
    render(<ApplicationEditor />);

    await user.type(screen.getByLabelText("Nama Aplikasi"), "Aplikasi Baru");
    await user.upload(screen.getByLabelText("Upload Banner"), localBannerFile("banner.png"));
    await user.click(screen.getByRole("button", { name: "Simpan" }));

    await waitFor(() => expect(adminFormRequest).toHaveBeenCalledTimes(1));
    const [path, options] = vi.mocked(adminFormRequest).mock.calls[0] as unknown as [
      string,
      { method?: string; formData?: FormData },
    ];
    expect(path).toBe("admin/applications");
    expect(options.method).toBe("POST");
    expect(options.formData?.get("name")).toBe("Aplikasi Baru");
    expect(options.formData?.get("banner")).toBeInstanceOf(File);
    expect(adminCreate).not.toHaveBeenCalled();
  });
});
