import { readFileSync } from "node:fs";

import { afterEach, expect, it } from "vitest";

const css = readFileSync("src/components/public/homepage-slider.module.css", "utf8");
const style = document.createElement("style");
const element = document.createElement("div");

afterEach(() => {
  style.remove();
  element.remove();
});

function sliderStyle(className: string) {
  element.className = className;
  return getComputedStyle(element);
}

it("keeps the entire banner visible and controls below the text on phones", () => {
  // jsdom does not evaluate viewport widths. Activate the phone rules explicitly.
  style.textContent = css.replaceAll("(max-width: 759px)", "all");
  document.body.append(style, element);

  expect(sliderStyle("media").aspectRatio).toBe("1600 / 700");
  expect(sliderStyle("image").objectFit).toBe("contain");
  expect(sliderStyle("panel").gridArea).toBe("2 / 1");
  expect(sliderStyle("controls").gridArea).toBe("3 / 1");
  for (const name of ["step previous", "indicators", "step next", "step pause"]) {
    expect(sliderStyle(name).position).toBe("static");
  }
});

it("retains the desktop overlay on the banner", () => {
  style.textContent = css;
  document.body.append(style, element);

  expect(sliderStyle("image").objectFit).toBe("cover");
  expect(sliderStyle("panel").gridArea).toBe("1 / 1");
  expect(sliderStyle("controls").gridArea).toBe("1 / 1");
  expect(sliderStyle("indicators").position).toBe("absolute");
});
