import { test, expect } from "@playwright/test";
import { ROUTES, expectNoHorizontalOverflow, hydrated, watchForErrors } from "./helpers";

for (const route of ROUTES) {
  test(`${route} renders cleanly`, async ({ page }) => {
    const problems = watchForErrors(page);
    const res = await page.goto(route);
    expect(res?.status()).toBe(200);
    await hydrated(page);
    await expect(page.locator("h1")).toHaveCount(1);
    await expect(page.locator("h1")).toBeVisible();
    await expect(page.getByRole("note").first()).toContainText("Not medical advice");
    await expect(page.locator("main")).not.toContainText(/\bNaN\b|\bundefined\b/);
    await expectNoHorizontalOverflow(page);
    expect(problems, problems.join("\n")).toEqual([]);
  });
}

test("unknown route shows the 404 page with a way back", async ({ page }) => {
  const res = await page.goto("/nope-not-a-page");
  expect(res?.status()).toBe(404);
  await expect(page.getByRole("heading", { level: 1 })).toContainText("isn't in the lens");
  await page.getByRole("link", { name: "Model explorer" }).last().click();
  await expect(page).toHaveURL(/\/explorer$/);
});

test("old 1.x URLs redirect to /legacy", async ({ page }) => {
  for (const p of ["try", "results", "external", "thresholds", "transparency", "evidence"]) {
    await page.goto(`/${p}`);
    await expect(page).toHaveURL(new RegExp(`/legacy/${p}$`));
  }
});

test("every internal link on the home page resolves", async ({ page, request }) => {
  await page.goto("/");
  const hrefs = await page.locator('a[href^="/"]').evaluateAll((as) => [...new Set(as.map((a) => (a as HTMLAnchorElement).getAttribute("href")!.split("#")[0]))]);
  expect(hrefs.length).toBeGreaterThanOrEqual(8);
  for (const href of hrefs) {
    const r = await request.get(href);
    expect(r.status(), href).toBe(200);
  }
});
