import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";

import { StaticPageScreen } from "@/components/public/static-page-screen";
import { StatisticsScreen } from "@/components/public/statistics-screen";
import { mapStatisticsScreenData } from "@/lib/cms-mappers/statistics";
import { sanitizeHtml } from "@/lib/sanitize-html";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

it("preserves nested preformatted text and resumes wrapping after the block", () => {
  const html = "<pre><code><span>a&nbsp;b</span></code><b>c&nbsp;d</b></pre><p>e&nbsp;f</p>";
  expect(sanitizeHtml(html)).toBe("<pre><code><span>a\u00a0b</span></code><b>c\u00a0d</b></pre><p>e f</p>");
});

it("wraps nested tables before rendering without rewriting literal HTML in text or attributes", () => {
  const output = sanitizeHtml(
    '<table title="&lt;table&gt;"><tr><td>&lt;table&gt;<table class="inner"></table></td></tr></table>',
  );
  const doc = new DOMParser().parseFromString(output, "text/html");
  expect(doc.querySelectorAll(".article-table-scroll > table")).toHaveLength(2);
  expect(doc.querySelector("table")?.getAttribute("title")).toBe("<table>");
  expect(doc.querySelector("td")?.textContent).toBe("<table>");
});

it("keeps native tables and updates scroll focus when fonts change", ({ onTestFinished }) => {
  const fonts = new EventTarget();
  const original = Object.getOwnPropertyDescriptor(document, "fonts");
  Object.defineProperty(document, "fonts", { value: fonts, configurable: true });
  onTestFinished(() => {
    if (original) Object.defineProperty(document, "fonts", original);
    else Reflect.deleteProperty(document, "fonts");
  });
  const observe = vi.spyOn(ResizeObserver.prototype, "observe");
  let shortWidth = 250;
  vi.spyOn(Element.prototype, "clientWidth", "get").mockReturnValue(300);
  const readWidth = vi.spyOn(Element.prototype, "scrollWidth", "get").mockImplementation(function (this: Element) {
    return this.id === "short" ? shortWidth : 600;
  });
  const { container } = render(<StaticPageScreen data={{
    breadcrumb: "Halaman", title: "Profil", description: "", variant: "default",
    pdfViewerEnabled: false, metaItems: [],
    bodyHtml: '<img src="/other.png" alt="Other"><pre>long</pre><pre id="short">short<img src="/image.png" alt="Diagram"></pre><table><caption>Staff</caption><tbody><tr><td>data</td></tr></tbody></table>',
  }} />);

  const table = screen.getByRole("table", { name: "Staff" });
  expect(observe).toHaveBeenCalledWith(table);
  expect(observe).toHaveBeenCalledWith(table.parentElement);
  expect(table).not.toHaveAttribute("tabindex");
  expect(table.parentElement).toHaveAttribute("tabindex", "0");
  expect(table.parentElement).toHaveAccessibleName("Staff");
  expect(screen.getByText("long")).toHaveAttribute("tabindex", "0");
  expect(screen.getByText("long")).toHaveAccessibleName();
  const short = container.querySelector("#short");
  expect(short).not.toHaveAttribute("tabindex");
  expect(short).not.toHaveAttribute("role");
  shortWidth = 450;
  fonts.dispatchEvent(new Event("loadingdone"));
  expect(short).toHaveAttribute("tabindex", "0");
  shortWidth = 250;
  fonts.dispatchEvent(new Event("loadingdone"));
  expect(short).not.toHaveAttribute("aria-label");
  expect(short).not.toHaveAttribute("tabindex");
  shortWidth = 500;
  readWidth.mockClear();
  screen.getByRole("img", { name: "Other" }).dispatchEvent(new Event("load"));
  expect(readWidth).not.toHaveBeenCalled();
  screen.getByRole("img", { name: "Diagram" }).dispatchEvent(new Event("load"));
  expect(short).toHaveAttribute("tabindex", "0");
});

it("lets keyboard users scroll the case table within a named region", () => {
  const data = mapStatisticsScreenData([{
    period: "2026-12", case_type: "perdata", classification: "Gugatan",
    sisa_bulan_lalu: 1, perkara_masuk: 1, putus: 1, minutasi: 0, belum_minutasi: 1, sisa: 1,
  }]);
  render(<StatisticsScreen data={data} />);
  expect(screen.getByRole("region", { name: "Tabel Rincian Perkara" })).toHaveAttribute("tabindex", "0");
});
