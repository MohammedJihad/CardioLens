import { test, expect } from "@playwright/test";
import studies from "../src/data/v2/studies.json";
import { hydrated } from "./helpers";

test("model comparison: setting, tier and metric controls redraw the forest plot", async ({ page }) => {
  await page.goto("/lab/models");
  await hydrated(page);
  const plot = page.getByRole("img", { name: /by model family/ }).first();
  await expect(plot).toHaveAttribute("aria-label", /ROC-AUC by model family, Temporal 2005–08/);
  await page.getByRole("button", { name: "NHANES III" }).click();
  await page.getByRole("button", { name: "Log loss" }).click();
  await expect(plot).toHaveAttribute("aria-label", /Log loss by model family, NHANES III/);
  await expect(page.getByRole("button", { name: "Log loss" })).toHaveAttribute("aria-pressed", "true");
});

test("calibration simulator: distortions change probabilities but never AUC", async ({ page }) => {
  await page.goto("/lab/calibration");
  await hydrated(page);
  const auc = page.getByTestId("metric-ROC-AUC").getByTestId("value");
  const ll = page.getByTestId("metric-Log loss").getByTestId("value");
  const auc0 = await auc.textContent();
  const ll0 = await ll.textContent();
  for (const preset of ["Over-confident", "Timid", "Inflated level"]) {
    await page.getByRole("button", { name: preset }).click();
    await expect(auc).toHaveText(auc0!);
    await expect(ll).not.toHaveText(ll0!);
  }
  await page.getByRole("button", { name: "As fitted" }).click();
  await expect(ll).toHaveText(ll0!);
});

test("transportability: applying the measured drift brings O/E to about 1", async ({ page }) => {
  await page.goto("/lab/transportability");
  await hydrated(page);
  const odds = studies.r2.cohorts.nhanes3.recalibration_in_the_large.logreg__tier0_office__all.era_drift_odds_ratio;
  const auc0 = await page.getByTestId("drift-auc").textContent();
  await page.getByRole("button", { name: /Apply measured drift/ }).click();
  await expect(page.getByTestId("drift-multiplier")).toHaveText(`×${odds.toFixed(2)}`);
  const oe = Number(await page.getByTestId("drift-oe").textContent());
  expect(oe).toBeGreaterThan(0.95);
  expect(oe).toBeLessThan(1.05);
  await expect(page.getByTestId("drift-auc")).toHaveText(auc0!);
});

test("fairness: tabs work with the keyboard (WAI-ARIA pattern)", async ({ page }) => {
  await page.goto("/lab/fairness");
  await hydrated(page);
  const tabs = page.getByRole("tab");
  await expect(tabs.first()).toHaveAttribute("aria-selected", "true");
  await tabs.first().focus();
  await page.keyboard.press("ArrowRight");
  await expect(tabs.nth(1)).toHaveAttribute("aria-selected", "true");
  await expect(tabs.nth(1)).toBeFocused();
  await expect(page.getByRole("tabpanel")).toHaveCount(1);
  await page.keyboard.press("Home");
  await expect(tabs.first()).toHaveAttribute("aria-selected", "true");
});

test("data explorer: switching the variable updates the cohort comparison", async ({ page }) => {
  await page.goto("/data");
  await hydrated(page);
  await page.getByRole("button", { name: "HbA1c" }).click();
  await expect(page.getByRole("img", { name: "Distribution of HbA1c by cohort" })).toBeVisible();
});

test("source chips open the result files on GitHub in a new tab", async ({ page }) => {
  await page.goto("/lab/transportability");
  const chip = page.getByRole("link", { name: /r2_results\.json/ }).first();
  await expect(chip).toHaveAttribute("href", /github\.com\/MohammedJihad\/CardioLens\/blob\/main\/research\/cardiolens2\/results\/r2_results\.json/);
  await expect(chip).toHaveAttribute("target", "_blank");
});
