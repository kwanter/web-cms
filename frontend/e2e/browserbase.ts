import { test as base, expect, type Page } from "@playwright/test";
import { Browserbase } from "@browserbasehq/sdk";
import { chromium, type Browser } from "playwright-core";

// One cloud browser session per test: create via the Browserbase API,
// drive it from Playwright over CDP, then let it close.
// Watch live / replay at https://www.browserbase.com/sessions/<sessionId>
export const test = base.extend<{ page: Page }>({
  page: async ({}, use) => {
    const apiKey = process.env.BROWSERBASE_API_KEY;
    if (!apiKey) {
      throw new Error(
        "BROWSERBASE_API_KEY is not set — add it to frontend/.env.local",
      );
    }

    const bb = new Browserbase({ apiKey });
    const session = await bb.sessions.create({});
    console.log(
      `Browserbase session: https://www.browserbase.com/sessions/${session.id}`,
    );

    let browser: Browser | undefined;
    try {
      browser = await chromium.connectOverCDP(session.connectUrl);
      const context = browser.contexts()[0];
      const page = context.pages()[0] ?? (await context.newPage());
      await use(page);
    } finally {
      await browser?.close();
    }
  },
});

export { expect };
