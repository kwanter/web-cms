import { render } from "@testing-library/react";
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
});
