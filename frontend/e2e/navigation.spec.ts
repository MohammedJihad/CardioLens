import { test, expect } from "@playwright/test";
import { hydrated } from "./helpers";

test("Labs menu: opens, is keyboard reachable, closes on Escape and returns focus", async ({ page }) => {
  await page.goto("/");
  await hydrated(page);
  const labs = page.getByRole("button", { name: "Labs", exact: true });
  await labs.click();
  await expect(labs).toHaveAttribute("aria-expanded", "true");
  await page.keyboard.press("Tab");
  await expect(page.locator("#labs-menu a").first()).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(page.locator("#labs-menu")).toHaveCount(0);
  await expect(labs).toBeFocused();
});

test("Labs menu links navigate to each lab", async ({ page }) => {
  for (const [name, path] of [["Model comparison", "/lab/models"], ["Calibration", "/lab/calibration"],
    ["Transportability", "/lab/transportability"], ["Fairness & robustness", "/lab/fairness"]] as const) {
    await page.goto("/");
    await hydrated(page);
    await page.getByRole("button", { name: "Labs", exact: true }).click();
    await page.locator("#labs-menu").getByRole("link", { name: new RegExp(name) }).click();
    await expect(page).toHaveURL(new RegExp(`${path}$`));
    await expect(page.getByRole("button", { name: "Labs", exact: true })).toBeVisible();
  }
});

test("skip link moves focus to the main content", async ({ page }) => {
  await page.goto("/");
  await hydrated(page);
  await page.keyboard.press("Tab");
  const skip = page.getByRole("link", { name: "Skip to main content" });
  await expect(skip).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/#main-content$/);
});

test("theme toggle switches themes and persists across reloads", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/");
  await hydrated(page);
  const html = page.locator("html");
  await page.getByRole("button", { name: /Switch to dark theme/ }).click();
  await expect(html).toHaveAttribute("data-theme", "dark");
  await page.reload();
  await expect(html).toHaveAttribute("data-theme", "dark");
  const bg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  expect(bg).toBe("rgb(14, 17, 23)");
  await page.getByRole("button", { name: /Switch to light theme/ }).click();
  await expect(html).toHaveAttribute("data-theme", "light");
});

test("reduced motion disables animations", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  const dur = await page.locator(".rise").first().evaluate((el) => getComputedStyle(el).animationDuration);
  expect(parseFloat(dur)).toBeLessThan(0.02);
});
