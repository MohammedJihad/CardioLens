import { expect, type Page } from "@playwright/test";

/** Every route the site ships (2.0 + legacy). */
export const ROUTES = [
  "/", "/explorer", "/lab/models", "/lab/calibration", "/lab/transportability", "/lab/fairness",
  "/data", "/library", "/about", "/legacy", "/legacy/try", "/legacy/results", "/legacy/external",
  "/legacy/thresholds", "/legacy/transparency", "/legacy/evidence",
] as const;

/**
 * Collect console errors, uncaught page errors and failed same-origin requests.
 * Calls to the legacy API host are excluded: tests mock or ignore it explicitly.
 */
export function watchForErrors(page: Page) {
  const problems: string[] = [];
  page.on("console", (m) => {
    if (m.type() === "error") problems.push(`console: ${m.text()}`);
  });
  page.on("pageerror", (e) => problems.push(`pageerror: ${e.message}`));
  page.on("requestfailed", (r) => {
    const url = new URL(r.url());
    if (url.hostname === "localhost") problems.push(`requestfailed: ${r.url()} ${r.failure()?.errorText}`);
  });
  page.on("response", (r) => {
    const url = new URL(r.url());
    if (url.hostname === "localhost" && r.status() >= 400 && !url.pathname.startsWith("/nope")) {
      problems.push(`http ${r.status()}: ${r.url()}`);
    }
  });
  return problems;
}

/** The page must not scroll sideways (a classic responsive-layout bug). */
export async function expectNoHorizontalOverflow(page: Page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow, "horizontal overflow in px").toBeLessThanOrEqual(1);
}

/** Wait until client components have hydrated (React attaches handlers). */
export async function hydrated(page: Page) {
  await page.waitForLoadState("networkidle");
}
