import { test, expect } from "./browserbase";

test.describe("public site smoke (Browserbase cloud browser)", () => {
  test("homepage responds 200 and renders a title", async ({ page }) => {
    const response = await page.goto("/", {
      waitUntil: "domcontentloaded",
    });
    expect(response?.status()).toBe(200);
    await expect(page).toHaveTitle(/.+/);
  });
});
