import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { HomeTabs } from "@/components/home-tabs";

import type { TopicTab } from "@/lib/cms-types";

const paginatedTabs: TopicTab[] = [
  {
    id: "berita",
    label: "Berita",
    items: Array.from({ length: 5 }, (_, index) => ({
      title: `Berita ${index + 1}`,
      description: `Ringkasan ${index + 1}`,
      meta: "Berita",
      href: `/berita/${index + 1}`,
    })),
  },
  {
    id: "pengumuman",
    label: "Pengumuman",
    items: [{ title: "Pengumuman 1", meta: "Pengumuman", href: "/pengumuman/1" }],
  },
];

describe("HomeTabs", () => {
  afterEach(cleanup);

  it("shows only the first page of topic cards by default", () => {
    render(<HomeTabs tabs={paginatedTabs} />);

    expect(screen.getByText("Berita 1")).toBeInTheDocument();
    expect(screen.getByText("Berita 3")).toBeInTheDocument();
    expect(screen.queryByText("Berita 4")).not.toBeInTheDocument();
    expect(screen.getByText("Halaman 1 dari 2")).toBeInTheDocument();
  });

  it("allows line breaks between words in pasted article titles without changing the link", () => {
    const href = "/artikel/pembuktian-cctv";
    const title = "Konstruksi\u00a0Hukum\u00a0Pembuktian\u00a0Rekaman\u00a0CCTV";
    render(<HomeTabs tabs={[{ id: "artikel", label: "Artikel", items: [{ title, href }] }]} />);

    expect(screen.getByRole("heading").textContent).toBe("Konstruksi Hukum Pembuktian Rekaman CCTV");
    expect(screen.getByRole("link", { name: /Konstruksi/ })).toHaveAttribute("href", href);
  });

  it("navigates to next and previous topic pages", () => {
    render(<HomeTabs tabs={paginatedTabs} />);

    fireEvent.click(screen.getByRole("button", { name: "Item berikutnya" }));

    expect(screen.queryByText("Berita 1")).not.toBeInTheDocument();
    expect(screen.getByText("Berita 4")).toBeInTheDocument();
    expect(screen.getByText("Berita 5")).toBeInTheDocument();
    expect(screen.getByText("Halaman 2 dari 2")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Item sebelumnya" }));

    expect(screen.getByText("Berita 1")).toBeInTheDocument();
    expect(screen.queryByText("Berita 4")).not.toBeInTheDocument();
  });

  it("resets to page one when switching tabs", () => {
    render(<HomeTabs tabs={paginatedTabs} />);

    fireEvent.click(screen.getByRole("button", { name: "Item berikutnya" }));
    fireEvent.click(screen.getByRole("tab", { name: "Pengumuman" }));
    fireEvent.click(screen.getByRole("tab", { name: "Berita" }));

    expect(screen.getByText("Berita 1")).toBeInTheDocument();
    expect(screen.queryByText("Berita 4")).not.toBeInTheDocument();
    expect(screen.getByText("Halaman 1 dari 2")).toBeInTheDocument();
  });

  it("hides pagination controls when a tab fits on one page", () => {
    render(<HomeTabs tabs={paginatedTabs} />);

    fireEvent.click(screen.getByRole("tab", { name: "Pengumuman" }));

    expect(screen.getByText("Pengumuman 1")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Item berikutnya" })).not.toBeInTheDocument();
    expect(screen.queryByText(/Halaman/)).not.toBeInTheDocument();
  });

  it("links to the active tab's category listing page", () => {
    render(<HomeTabs tabs={paginatedTabs} />);

    expect(screen.getByRole("link", { name: "Lihat semua berita" })).toHaveAttribute("href", "/berita");

    fireEvent.click(screen.getByRole("tab", { name: "Pengumuman" }));

    expect(screen.getByRole("link", { name: "Lihat semua pengumuman" })).toHaveAttribute("href", "/pengumuman");
  });

  it("renders two full pages of three items when a tab receives six items", () => {
    const sixItemTabs: TopicTab[] = [
      {
        id: "kegiatan",
        label: "Kegiatan",
        items: Array.from({ length: 6 }, (_, index) => ({
          title: `Kegiatan ${index + 1}`,
          description: `Ringkasan ${index + 1}`,
          meta: "Kegiatan",
          href: `/kegiatan/${index + 1}`,
        })),
      },
    ];

    render(<HomeTabs tabs={sixItemTabs} />);

    expect(screen.getByText("Kegiatan 1")).toBeInTheDocument();
    expect(screen.getByText("Kegiatan 3")).toBeInTheDocument();
    expect(screen.queryByText("Kegiatan 4")).not.toBeInTheDocument();
    expect(screen.getByText("Halaman 1 dari 2")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Item berikutnya" }));

    expect(screen.getByText("Kegiatan 4")).toBeInTheDocument();
    expect(screen.getByText("Kegiatan 5")).toBeInTheDocument();
    expect(screen.getByText("Kegiatan 6")).toBeInTheDocument();
    expect(screen.getByText("Halaman 2 dari 2")).toBeInTheDocument();
  });
});
