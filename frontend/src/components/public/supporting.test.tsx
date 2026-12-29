import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import {
  OfficialLinksWidget,
  ServiceHoursWidget,
  SidebarSearchForm,
  SocialLinksWidget,
  VisitorStatsWidget,
} from "@/components/public/supporting";

afterEach(cleanup);

describe("service hours widget (extracted home sidebar block)", () => {
  it("separates configurable court hours from existing PTSP hours without inventing court times", () => {
    render(<ServiceHoursWidget settings={{ service_hours_mon_thu: "08.30 - 16.00 WITA" }} />);
    expect(screen.getByRole("heading", { level: 2, name: "Jam Kerja Pengadilan" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 2, name: "Jam Layanan PTSP" })).toBeInTheDocument();
    expect(screen.getAllByText("Belum dikonfigurasi")).toHaveLength(4);
    expect(screen.getByText("08.30 - 16.00 WITA")).toBeInTheDocument();
  });

  it("renders court work and break times independently for each day group", () => {
    render(<ServiceHoursWidget settings={{
      court_work_hours_mon_thu: "07.30 - 16.00 WITA",
      court_break_hours_mon_thu: "12.00 - 13.00 WITA",
      court_work_hours_fri: "07.30 - 16.30 WITA",
      court_break_hours_fri: "11.30 - 13.00 WITA",
    }} />);
    expect(screen.getByText("07.30 - 16.00 WITA")).toBeInTheDocument();
    expect(screen.getByText("07.30 - 16.30 WITA")).toBeInTheDocument();
    expect(screen.getByText("12.00 - 13.00 WITA")).toBeInTheDocument();
    expect(screen.getByText("11.30 - 13.00 WITA")).toBeInTheDocument();
  });

  it("keeps the existing fallback hours when settings are empty", () => {
    render(<ServiceHoursWidget settings={{}} />);

    // Both day rows share the same fallback hours string; break rows render
    // "Istirahat <time>" inside a single span.
    expect(screen.getAllByText("08.00 — 16.00 WITA")).toHaveLength(2);
    expect(screen.getByText(/12\.00 — 13\.00/)).toBeInTheDocument();
    expect(screen.getAllByText("Senin — Kamis")).toHaveLength(2);
    expect(screen.getAllByText("Jumat")).toHaveLength(2);
  });

  it("renders configured hours exactly as stored", () => {
    render(
      <ServiceHoursWidget
        settings={{
          service_hours_mon_thu: "07.30 — 15.30 WITA",
          break_hours_mon_thu: "11.30 — 12.30",
          service_hours_fri: "07.30 — 14.00 WITA",
          break_hours_fri: "11.00 — 12.30",
        }}
      />,
    );

    expect(screen.getByText("07.30 — 15.30 WITA")).toBeInTheDocument();
    expect(screen.getByText("07.30 — 14.00 WITA")).toBeInTheDocument();
  });
});

describe("sidebar search form", () => {
  it("submits a real GET search to /pencarian with the q parameter", () => {
    render(<SidebarSearchForm />);

    const form = screen.getByRole("search");
    expect(form).toHaveAttribute("action", "/pencarian");
    expect(form).toHaveAttribute("method", "get");
    expect(screen.getByLabelText("Kata kunci pencarian")).toHaveAttribute("name", "q");
    expect(screen.getByRole("button", { name: "Cari" })).toBeInTheDocument();
  });
});

describe("visitor statistics widget", () => {
  it("renders a real zero as 0 and a missing metric as an explicit dash", () => {
    render(<VisitorStatsWidget stats={{ total: 0, today: 7, week: null, month: 12, year: null }} />);

    expect(screen.getByText("Total")).toBeInTheDocument();
    const totalRow = screen.getByText("Total").closest("div");
    expect(totalRow?.textContent).toContain("0");
    expect(totalRow?.textContent).not.toContain("–");

    const weekRow = screen.getByText("Minggu ini").closest("div");
    expect(weekRow?.textContent).toContain("–");
  });

  it("states honestly when the payload has no statistics", () => {
    render(<VisitorStatsWidget stats={null} />);

    expect(screen.getByText(/belum tersedia/i)).toBeInTheDocument();
  });

  it("omits the widget entirely when stats are not provided at all", () => {
    const { container } = render(<VisitorStatsWidget />);

    expect(container.querySelector(".supporting-stats")).toBeNull();
  });
});

describe("official and social link widgets", () => {
  it("places the website icon before its label and replaces a failed icon", () => {
    const { container } = render(<OfficialLinksWidget links={[{ label: "MA", href: "https://mahkamahagung.go.id/news" }]} />);
    const icon = container.querySelector("img");
    expect(icon).toHaveAttribute("src", "https://mahkamahagung.go.id/favicon.ico");
    expect(icon).toHaveAttribute("referrerpolicy", "no-referrer");
    if (!icon) throw new Error("Missing website icon");
    expect(icon.compareDocumentPosition(screen.getByText("MA")) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    fireEvent.error(icon);
    expect(container.querySelector("img")).toBeNull();
    expect(container.querySelector(".supporting-offlinks__icon svg")).not.toBeNull();
  });

  it("uses the court emblem for internal links", () => {
    const { container } = render(<OfficialLinksWidget links={[{ label: "Survei", href: "/survei" }]} />);
    expect(container.querySelector("img")).toHaveAttribute("src", "/assets/pn-tanah-grogot-logo-144.png");
  });

  it("includes distinct platform icons beside the social labels", () => {
    const { container } = render(<SocialLinksWidget links={[
      { label: "Facebook", href: "https://facebook.com/pn" },
      { label: "Instagram", href: "https://instagram.com/pn" },
      { label: "YouTube", href: "https://youtube.com/@pn" },
    ]} />);
    const paths = Array.from(container.querySelectorAll(".supporting-social a svg path"), (path) => path.getAttribute("d"));
    expect(paths).toHaveLength(3);
    expect(new Set(paths).size).toBe(3);
  });

  it("renders configured official links as safe new-tab links", () => {
    render(
      <OfficialLinksWidget
        links={[
          { label: "Mahkamah Agung RI", href: "https://mahkamahagung.go.id" },
          { label: "Badilum", href: "https://badilum.mahkamahagung.go.id" },
        ]}
      />,
    );

    const link = screen.getByText("Mahkamah Agung RI").closest("a");
    expect(link).toHaveAttribute("href", "https://mahkamahagung.go.id");
    expect(link).toHaveAttribute("target", "_blank");
    expect(link).toHaveAttribute("rel", expect.stringContaining("noopener"));
  });

  it("omits the official links widget when nothing is configured", () => {
    const { container } = render(<OfficialLinksWidget links={[]} />);

    expect(container.querySelector(".supporting-offlinks")).toBeNull();
  });

  it("omits the social widget when nothing is configured", () => {
    const { container } = render(<SocialLinksWidget links={[]} />);

    expect(container.querySelector(".supporting-social")).toBeNull();
  });

  it("renders configured social links with accessible names", () => {
    render(<SocialLinksWidget links={[{ label: "YouTube", href: "https://youtube.test/@pn" }]} />);

    const link = screen.getByRole("link", { name: /youtube/i });
    expect(link).toHaveAttribute("href", "https://youtube.test/@pn");
    expect(link).toHaveAttribute("target", "_blank");
  });
});
