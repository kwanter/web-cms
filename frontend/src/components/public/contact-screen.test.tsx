import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { ContactScreen } from "./contact-screen";

import type { ContactScreenData } from "@/lib/cms-types";

afterEach(cleanup);

const data: ContactScreenData = {
  breadcrumb: "Hubungi Kami",
  title: "Hubungi Kami",
  description: "",
  details: [{ label: "Alamat", value: "Jl. Jenderal Sudirman No. 19, Tanah Grogot" }],
  socialItems: [],
  mapEmbed: "",
  aphLinks: [],
};

describe("contact map", () => {
  it("shows a Google Maps search for the configured office address", () => {
    render(<ContactScreen data={data} />);
    const frame = screen.getByTitle("Peta lokasi kantor Pengadilan Negeri Tanah Grogot");
    const url = new URL(frame.getAttribute("src")!);
    expect(url.origin).toBe("https://www.google.com");
    expect(url.pathname).toBe("/maps");
    expect(url.searchParams.get("q")).toContain(data.details[0]!.value);
    expect(url.searchParams.get("output")).toBe("embed");
  });

  it("shows an honest empty state when no address or usable map exists", () => {
    render(<ContactScreen data={{ ...data, details: [], mapEmbed: "<script>alert(1)</script>" }} />);
    expect(screen.getByText(/peta lokasi belum tersedia/i)).toBeInTheDocument();
    expect(screen.queryByTitle("Peta lokasi kantor Pengadilan Negeri Tanah Grogot")).not.toBeInTheDocument();
  });
});
