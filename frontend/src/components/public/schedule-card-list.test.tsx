import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { ScheduleCardList } from "@/components/public/schedule-card-list";

describe("ScheduleCardList", () => {
  it("keeps normalized party line breaks as plain text in the card", () => {
    const partiesSummary = "Pihak pertama\nPihak kedua";
    const { container } = render(
      <ScheduleCardList
        items={[
          {
            case_number: "12/Pdt.G/2026/PN Tgt",
            agenda: "Sidang Pertama",
            hearing_date: "2026-10-19",
            hearing_time: "09:00:00",
            courtroom: null,
            parties_summary: partiesSummary,
          },
        ]}
      />,
    );

    const parties = container.querySelector(".schedule-card__parties");
    expect(parties?.textContent).toBe(`Pihak:\n${partiesSummary}`);
    expect(parties?.querySelector("br")).toBeNull();
  });

  it("moves an existing Pihak label to its own line without duplicating it", () => {
    const partiesSummary = "Pihak: 1.PT. PERKEBUNAN NUSANTARA IV\n2.TUMPAL H.S.M. BUTAR-BUTAR";
    const { container } = render(
      <ScheduleCardList
        items={[
          {
            case_number: "24/Pdt.G/2026/PN Tgt",
            agenda: "Pemeriksaan Setempat",
            hearing_date: "2026-10-19",
            hearing_time: "10:00:00",
            courtroom: "Koesoemah Atmadja",
            parties_summary: partiesSummary,
          },
        ]}
      />,
    );

    const parties = container.querySelector(".schedule-card__parties");
    expect(parties?.textContent).toBe(
      "Pihak:\n1.PT. PERKEBUNAN NUSANTARA IV\n2.TUMPAL H.S.M. BUTAR-BUTAR",
    );
    expect(parties?.querySelector("br")).toBeNull();
  });

  it("preserves the source-provided label", () => {
    const { container } = render(
      <ScheduleCardList
        items={[
          {
            case_number: "217/Pid.Sus/2026/PN Tgt",
            agenda: "Tuntutan Pidana",
            hearing_date: "2026-10-19",
            hearing_time: "12:30:00",
            courtroom: "Koesoemah Atmadja",
            parties_summary: "Terdakwa: 1.SYAFRUDIN\n2.MUHAMAD HANDOYO",
          },
        ]}
      />,
    );

    expect(container.querySelector(".schedule-card__parties")?.textContent).toBe(
      "Terdakwa:\n1.SYAFRUDIN\n2.MUHAMAD HANDOYO",
    );
  });

  it("does not leave a blank line when a summary contains only its label", () => {
    const { container } = render(
      <ScheduleCardList
        items={[
          {
            case_number: "217/Pid.Sus/2026/PN Tgt",
            agenda: "Tuntutan Pidana",
            hearing_date: "2026-10-19",
            hearing_time: "12:30:00",
            courtroom: "Koesoemah Atmadja",
            parties_summary: "Pihak:",
          },
        ]}
      />,
    );

    expect(container.querySelector(".schedule-card__parties")?.textContent).toBe("Pihak:");
  });

  it.each([
    {
      summary: "Terdakwa: 1.SYAFRUDIN\n2.MUHAMAD HANDOYO",
      expected: "Terdakwa:\n1.SYAFRUDIN\n2.MUHAMAD HANDOYO",
    },
    {
      summary: "Penggugat: Contoh A\nTergugat:\nContoh B\nTurut Tergugat:\nContoh C",
      expected: "Penggugat:\nContoh A\nTergugat:\nContoh B\nTurut Tergugat:\nContoh C",
    },
  ])("keeps every party group in the card and detail dialog: $summary", async ({ summary, expected }) => {
    const { container } = render(
      <ScheduleCardList
        items={[
          {
            case_number: "217/Pid.Sus/2026/PN Tgt",
            agenda: "Tuntutan Pidana",
            hearing_date: "2026-10-19",
            hearing_time: "12:30:00",
            courtroom: "Koesoemah Atmadja",
            parties_summary: summary,
          },
        ]}
      />,
    );

    expect(container.querySelector(".schedule-card__parties")?.textContent).toBe(expected);

    const card = container.querySelector(".schedule-card");
    expect(card).not.toBeNull();
    if (!card) return;

    fireEvent.click(card);
    const dialog = await screen.findByRole("dialog");
    expect(dialog.querySelector(".perkara-detail__parties")?.textContent).toBe(expected);
  });
});
