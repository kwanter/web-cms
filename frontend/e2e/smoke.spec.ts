import { test, expect } from "@playwright/test";

test.describe("public site smoke", () => {
  test("homepage responds 200 and renders a title", async ({ page, baseURL }) => {
    if (process.env.CI_SMOKE_STANDALONE === "1") {
      await page.route("**/*", (route) =>
        new URL(route.request().url()).origin === baseURL ? route.continue() : route.abort(),
      );
    }
    const response = await page.goto("/", {
      waitUntil: "domcontentloaded",
    });
    expect(response?.status()).toBe(200);
    await expect(page).toHaveTitle(/.+/);
  });
});
