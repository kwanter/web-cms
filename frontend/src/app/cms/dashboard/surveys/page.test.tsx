import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const replaceMock = vi.fn();
let searchParams = new URLSearchParams("");

vi.mock("next/navigation", () => ({
  useSearchParams: () => searchParams,
  usePathname: () => "/cms/dashboard/surveys",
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

import { adminList, adminDelete } from "@/lib/cms-admin-client";

import SurveysPage from "./page";

import type { AdminSurvey } from "@/lib/cms-admin-types";

const survey: AdminSurvey = {
  id: 5,
  survey_type: "Survei Kepuasan Masyarakat",
  period: "Triwulan I 2026",
  score: 88.5,
  max_score: 100,
  link_detail: null,
  summary: "Kepuasan layanan tinggi",
  respondents_total: 120,
  respondents_male: 60,
  respondents_female: 60,
  edu_tidak_sekolah: 0,
  edu_sd: 5,
  edu_smp: 10,
  edu_sma_smk: 40,
  edu_d1: 5,
  edu_d2: 5,
  edu_d3: 10,
  edu_d4: 10,
  edu_s1: 30,
  edu_s2: 4,
  edu_s3: 1,
  created_at: "2026-08-01T00:00:00.000Z",
  updated_at: "2026-08-01T00:00:00.000Z",
};

const paginated = (data: AdminSurvey[], lastPage = 1) => ({
  data,
  meta: { current_page: 1, last_page: lastPage, per_page: 10, total: data.length },
});

describe("SurveysPage", () => {
  beforeEach(() => {
    replaceMock.mockClear();
    searchParams = new URLSearchParams("");
    vi.mocked(adminList).mockReset();
    vi.mocked(adminDelete).mockReset();
  });
  afterEach(cleanup);

  it("loads surveys from the admin client and renders them", async () => {
    vi.mocked(adminList).mockResolvedValue(paginated([survey]));

    render(<SurveysPage />);

    await waitFor(() =>
      expect(adminList).toHaveBeenCalledWith(
        "admin/surveys",
        expect.objectContaining({ page: 1 }),
        expect.any(AbortSignal),
      ),
    );
    expect((await screen.findAllByText(survey.survey_type)).length).toBeGreaterThan(0);
  });

  it("deletes a survey through the right endpoint", async () => {
    vi.mocked(adminList).mockResolvedValue(paginated([survey]));
    vi.mocked(adminDelete).mockResolvedValue(undefined);

    const user = userEvent.setup();
    render(<SurveysPage />);

    const table = await screen.findByRole("table");
    const row = within(table).getByText(survey.survey_type).closest("tr");
    expect(row).not.toBeNull();
    await user.click(within(row as HTMLElement).getByRole("button"));

    const deleteButton = await screen.findByRole("menuitem", { name: /hapus/i });
    await user.click(deleteButton);

    const dialog = await screen.findByRole("dialog");
    expect(
      within(dialog).getByText(/Survei Kepuasan Masyarakat/),
    ).toBeInTheDocument();
    await user.click(within(dialog).getByRole("button", { name: "Hapus" }));

    await waitFor(() =>
      expect(adminDelete).toHaveBeenCalledWith("admin/surveys", survey.id),
    );
  });
});
