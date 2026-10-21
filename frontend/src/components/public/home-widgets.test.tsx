import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import {
  AchievementWidget,
  RoleModelAgenPerubahanWidget,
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

  it("labels the survey total as respondents", () => {
    const items: ListItem[] = [{
      title: "SKM 3.90",
      respondents: { total: 50, male: 21, female: 29, education: {} },
    }];

    render(<SurveySidebarWidget items={items} />);

    expect(screen.getByText(/50 responden/)).toBeInTheDocument();
    expect(screen.queryByText(/50 mengisi/)).not.toBeInTheDocument();
  });

  it("renders Role Model and Agen Perubahan links with correct targets", () => {
    render(<RoleModelAgenPerubahanWidget />);

    const roleModelLink = screen.getByRole("link", { name: /role model/i });
    expect(roleModelLink).toHaveAttribute("href", "/halaman/profil-role-model");

    const agenPerubahanLink = screen.getByRole("link", { name: /agen perubahan/i });
    expect(agenPerubahanLink).toHaveAttribute("href", "/halaman/profil-agen-perubahan");
  });
});
