import { test, expect } from "@playwright/test";
import { ROUTES, expectNoHorizontalOverflow, hydrated } from "./helpers";

for (const route of ROUTES) {
  test(`mobile: ${route} fits the screen`, async ({ page }) => {
    await page.goto(route);
    await hydrated(page);
    await expect(page.locator("h1")).toBeVisible();
    await expectNoHorizontalOverflow(page);
  });
}

test("mobile menu opens, lists the labs and navigates", async ({ page }) => {
  await page.goto("/");
  await hydrated(page);
  await page.getByRole("button", { name: "Open menu" }).click();
  const panel = page.locator("#mobile-nav");
  await expect(panel).toBeVisible();
  await panel.getByRole("link", { name: "Calibration" }).click();
  await expect(page).toHaveURL(/\/lab\/calibration$/);
  await expect(page.locator("#mobile-nav")).toHaveCount(0);
});

test("mobile explorer keeps the score visible while editing inputs", async ({ page }) => {
  await page.goto("/explorer");
  await hydrated(page);
  const bar = page.getByTestId("mobile-score");
  await expect(bar).toBeVisible();
  await page.getByRole("button", { name: /^Pattern D/ }).click();
  await expect(bar).toHaveText("39%");
  await expect(page.getByTestId("model-score")).toHaveText("39%");
});
