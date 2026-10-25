import { describe, expect, it } from "vitest";

import { mapApplicationSlide } from "./shared";

import type { ApiApplication } from "@/lib/cms-types";

const application: ApiApplication = {
  name: "Service", slug: "service", description: null, url_link: "/service",
  icon_path: null, banner_path: null, category: "public", location: "homepage", is_active: true,
};

describe("configured service assets", () => {
  it("keeps banner and icon separate from legacy fallback images", () => {
    const empty = mapApplicationSlide(application, 0);
    expect(empty.backgroundImage).toBe("");
    expect(empty.icon).toBe("");
    const configured = mapApplicationSlide({ ...application, banner_path: "/assets/banner.jpg", icon_path: "/assets/icon.png" }, 0);
    expect(configured.backgroundImage).toBe("/assets/banner.jpg");
    expect(configured.icon).toBe("/assets/icon.png");
  });

  it("does not expose unsafe configured asset schemes", () => {
    const mapped = mapApplicationSlide({ ...application, banner_path: "javascript:alert(1)", icon_path: "data:image/svg+xml,bad" }, 0);
    expect(mapped.backgroundImage).toBe("");
    expect(mapped.icon).toBe("");
  });
});
