import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";

import { PersonnelProfilesWidget } from "./personnel-profiles-widget";

afterEach(cleanup);

it("uses the portrait photo frame for role models and change agents", () => {
  const profile = { id: 1, category: "role_model" as const, name: "Siti", position: "Panitera", period: "2026", photo_url: "/siti.jpg", href: "/halaman/profil-role-model" };
  render(<PersonnelProfilesWidget profiles={[profile, { ...profile, id: 2, category: "change_agent", name: "Budi" }]} />);

  expect(screen.getByRole("img", { name: "Siti" })).toHaveClass("personnel-profile-card__photo");
  expect(screen.getByRole("img", { name: "Budi" })).toHaveClass("personnel-profile-card__photo");
  const css = readFileSync(resolve(process.cwd(), "src/app/globals.css"), "utf8");
  const rule = css.match(/\.personnel-profile-card__photo\s*\{([^}]*)\}/)?.[1] ?? "";
  expect(rule).toMatch(/aspect-ratio:\s*3\s*\/\s*4\s*;/);
  expect(rule).toMatch(/object-fit:\s*cover\s*;/);
  expect(rule).toMatch(/object-position:\s*center\s*;/);
});
