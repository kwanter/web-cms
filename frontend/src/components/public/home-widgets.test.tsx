import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import {
  AchievementWidget,
  SurveySidebarWidget,
  UcapanWidget,
} from "@/components/public/home-widgets";

import type { ListItem } from "@/lib/cms-types";

afterEach(cleanup);

describe("homepage Sidebar labels", () => {
  it("removes only the trailing Ucapan category from card metadata", () => {
    const items: ListItem[] = [{
      title: "Draft Ucapan",
      meta: "16 Oktober 2026 • Humas • Ucapan",
      href: "/ucapan/draft",
    }];

    render(<UcapanWidget items={items} />);

    expect(screen.getByText("16 Oktober 2026 • Humas")).toBeInTheDocument();
    expect(screen.queryByText("Ucapan", { selector: ".ucapan-widget__meta" })).not.toBeInTheDocument();
  });

  it("removes only the trailing Prestasi category from card metadata", () => {
    const items: ListItem[] = [{
      title: "Dokumentasi kegiatan bulanan",
      meta: "8 Agustus 2026 • Humas • Prestasi",
      href: "/prestasi/kegiatan",
    }];

    render(<AchievementWidget items={items} />);

    expect(screen.getByText("8 Agustus 2026 • Humas")).toBeInTheDocument();
    expect(screen.queryByText("Prestasi", { selector: ".achievement-widget__meta" })).not.toBeInTheDocument();
  });

  it.each(["IPK", "IPAK"])("displays %s as IPAK without changing its score", (code) => {
    render(<SurveySidebarWidget items={[{ title: `${code} 3.90`, scoreMax: 4 }]} />);

    expect(screen.getByText("IPAK")).toBeInTheDocument();
    expect(screen.getByText("Indeks Persepsi Anti Korupsi")).toBeInTheDocument();
    expect(screen.getByLabelText("Nilai 3.90 dari 4")).toBeInTheDocument();
  });

  it("labels the survey total as respondents", () => {
    const items: ListItem[] = [{
      title: "SKM 3.90",
      respondents: { total: 50, male: 21, female: 29, education: {} },
    }];

    render(<SurveySidebarWidget items={items} />);

    expect(screen.getByText(/50 responden/)).toBeInTheDocument();
    expect(screen.queryByText(/50 mengisi/)).not.toBeInTheDocument();
  });

  it("gives the score its own labelled block instead of the name row", () => {
    const items: ListItem[] = [{
      title: "SKM 3.90",
      scoreMax: 4,
      respondents: { total: 50, male: 21, female: 29, education: {} },
    }];

    const { container } = render(<SurveySidebarWidget items={items} />);

    const score = container.querySelector('[aria-label="Nilai 3.90 dari 4"]');
    expect(score).not.toBeNull();
    expect(score).toHaveTextContent("3.90");
    expect(score).toHaveTextContent("/4");
    expect(score?.closest(".survey-widget__head")).toBeNull();
  });

  it("collapses the education breakdown outside the card link", () => {
    const items: ListItem[] = [{
      title: "SKM 3.90",
      scoreMax: 4,
      respondents: {
        total: 50,
        male: 21,
        female: 29,
        education: { tidak_sekolah: 5, sd: 5, smp: 10 },
      },
    }];

    const { container } = render(<SurveySidebarWidget items={items} />);

    const details = container.querySelector("details");
    expect(details).not.toBeNull();
    expect(details).not.toHaveAttribute("open");
    expect(screen.getByText("Rincian responden")).toBeInTheDocument();
    expect(container.querySelector("a details")).toBeNull();
    expect(screen.getByText("Tidak Sekolah")).toBeInTheDocument();
  });
});
