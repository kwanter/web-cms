import { test, expect } from "@playwright/test";

test.describe("public site smoke", () => {
  test("homepage responds 200 and renders a title", async ({ page }) => {
    const response = await page.goto("/", {
      waitUntil: "domcontentloaded",
    });
    expect(response?.status()).toBe(200);
    await expect(page).toHaveTitle(/.+/);
  });
});
