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
    adminShow: vi.fn(),
    adminUpdate: vi.fn(),
  };
});

import { adminCreate, adminShow, adminUpdate } from "@/lib/cms-admin-client";

import SurveyEditor from "./survey-editor";

import type { AdminSurvey } from "@/lib/cms-admin-types";

const survey: AdminSurvey = {
  id: 7,
  survey_type: "IKM",
  period: "2026-T1",
  score: 85.5,
  max_score: 100,
  link_detail: "https://example.test/laporan",
  summary: "Ringkasan IKM",
  respondents_total: 120,
  respondents_male: 70,
  respondents_female: 50,
  edu_tidak_sekolah: 1,
  edu_sd: 2,
  edu_smp: 3,
  edu_sma_smk: 4,
  edu_d1: 5,
  edu_d2: 6,
  edu_d3: 7,
  edu_d4: 8,
  edu_s1: 12,
  edu_s2: 9,
  edu_s3: 10,
  created_at: "2026-08-01T00:00:00.000Z",
  updated_at: "2026-08-01T00:00:00.000Z",
};

describe("SurveyEditor", () => {
  beforeEach(() => {
    pushMock.mockClear();
    vi.mocked(adminCreate).mockReset();
    vi.mocked(adminShow).mockReset();
    vi.mocked(adminUpdate).mockReset();
  });
  afterEach(cleanup);

  it("edit mode: loads the survey and renders loaded values in their inputs", async () => {
    vi.mocked(adminShow).mockResolvedValue({ data: survey });

    render(<SurveyEditor surveyId={survey.id} />);

    await waitFor(() =>
      expect(adminShow).toHaveBeenCalledWith("admin/surveys", survey.id),
    );
    expect(await screen.findByLabelText("Tipe Survei")).toHaveValue("IKM");
    expect(screen.getByLabelText("S1")).toHaveValue(12);
  });

  it("edit mode: submitting an unchanged form updates the record and redirects", async () => {
    vi.mocked(adminShow).mockResolvedValue({ data: survey });
    vi.mocked(adminUpdate).mockResolvedValue({ data: survey });

    const user = userEvent.setup();
    render(<SurveyEditor surveyId={survey.id} />);

    await screen.findByLabelText("Tipe Survei");
    await user.click(screen.getByRole("button", { name: "Simpan" }));

    await waitFor(() =>
      expect(adminUpdate).toHaveBeenCalledWith("admin/surveys", survey.id, {
        survey_type: "IKM",
        period: "2026-T1",
        score: 85.5,
        max_score: 100,
        link_detail: "https://example.test/laporan",
        summary: "Ringkasan IKM",
        respondents_total: 120,
        respondents_male: 70,
        respondents_female: 50,
        edu_tidak_sekolah: 1,
        edu_sd: 2,
        edu_smp: 3,
        edu_sma_smk: 4,
        edu_d1: 5,
        edu_d2: 6,
        edu_d3: 7,
        edu_d4: 8,
        edu_s1: 12,
        edu_s2: 9,
        edu_s3: 10,
      }),
    );
    expect(pushMock).toHaveBeenCalledWith("/cms/dashboard/surveys");
  });

  it("create mode: submitting creates the record and redirects", async () => {
    vi.mocked(adminCreate).mockResolvedValue({ data: survey });

    const user = userEvent.setup();
    render(<SurveyEditor />);

    await user.click(screen.getByRole("button", { name: "Simpan" }));

    await waitFor(() =>
      expect(adminCreate).toHaveBeenCalledWith(
        "admin/surveys",
        expect.objectContaining({ survey_type: "", edu_s1: null }),
      ),
    );
    expect(pushMock).toHaveBeenCalledWith("/cms/dashboard/surveys");
  });
});
