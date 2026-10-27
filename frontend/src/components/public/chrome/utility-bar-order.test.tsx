import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";

import { mapChromeViewModel } from "@/lib/cms-mappers";

import { UtilityBar } from "./utility-bar";

afterEach(cleanup);

it("renders configured integrity logos after social links", () => {
  const settings = mapChromeViewModel(
    { settings: { social_links: { Instagram: "https://instagram.com/" }, wbk_logo: "/wbk.png", wbbm_logo: "/wbbm.png" }, visitor_stats: { total: 0, today: 0, week: 0, month: 0, year: 0 } },
    { header: [], footer: [] },
  ).settings;
  render(<UtilityBar settings={settings} />);

  const social = screen.getByRole("link", { name: "Instagram" });
  const wbk = screen.getByRole("img", { name: "Logo WBK" });
  const wbbm = screen.getByRole("img", { name: "Logo WBBM" });
  expect(social.compareDocumentPosition(wbk) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  expect(wbk.compareDocumentPosition(wbbm) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
});
