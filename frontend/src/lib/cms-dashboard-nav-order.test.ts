import { expect, it } from "vitest";

import { NAV_ITEMS } from "./cms-dashboard-nav";

it("places Dashboard first and personnel profiles after the homepage slider", () => {
  const paths = NAV_ITEMS.map((item) => item.href);

  expect(paths[0]).toBe("/cms/dashboard");
  expect(paths.indexOf("/cms/dashboard/personnel-profiles")).toBe(
    paths.indexOf("/cms/dashboard/homepage-slides") + 1,
  );
});
