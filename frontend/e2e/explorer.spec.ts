import { test, expect } from "@playwright/test";
import { score, percentileOf } from "../src/lib/v2/engine";
import { fmtScore } from "../src/lib/v2/format";
import { PRESETS } from "../src/lib/v2/presets";
import model from "../src/data/v2/model-lr.json";
import { hydrated, watchForErrors } from "./helpers";
import type { TierCoefficients } from "../src/lib/v2/engine";

const tier0 = model.tiers.tier0_office as unknown as TierCoefficients & { reference_population: { percentiles: number[] } };
const tier1 = model.tiers.tier1_labs as unknown as TierCoefficients;

test.beforeEach(async ({ page }) => {
  await page.goto("/explorer");
  await hydrated(page);
});

test("each preset shows exactly the score the engine computes", async ({ page }) => {
  const problems = watchForErrors(page);
  for (const p of PRESETS) {
    await page.getByRole("button", { name: new RegExp(`^${p.label}`) }).click();
    await expect(page.getByTestId("model-score")).toHaveText(fmtScore(score(tier0, p.p).probability));
  }
  expect(problems).toEqual([]);
});

test("Pattern D matches the frozen Python model (0.39158 → 39%)", async ({ page }) => {
  // 0.39158158556807005 was recomputed in plain Python from the frozen coefficients.
  await page.getByRole("button", { name: /^Pattern D/ }).click();
  await expect(page.getByTestId("model-score")).toHaveText("39%");
  expect(Math.abs(score(tier0, PRESETS[3].p).probability - 0.39158158556807005)).toBeLessThan(1e-12);
});

test("percentile text follows the reference distribution", async ({ page }) => {
  await page.getByRole("button", { name: /^Pattern A/ }).click();
  const p = score(tier0, PRESETS[0].p).probability;
  const pct = Math.round(percentileOf(p, tier0.reference_population.percentiles));
  await expect(page.locator("main")).toContainText(`${pct}`);
});

test("switching to the lab tier reveals lab inputs and rescoring", async ({ page }) => {
  await page.getByRole("button", { name: /^Pattern C/ }).click();
  await page.getByRole("button", { name: "+ labs" }).click();
  await expect(page.getByLabel("HDL cholesterol", { exact: false }).first()).toBeVisible();
  await expect(page.getByTestId("model-score")).toHaveText(fmtScore(score(tier1, PRESETS[2].p).probability));
});

test("marking an input unknown imputes it exactly like the model", async ({ page }) => {
  await page.getByRole("button", { name: /^Pattern B/ }).click();
  await page.getByRole("checkbox", { name: "Systolic blood pressure: unknown" }).check();
  await expect(page.getByTestId("imputed-note")).toContainText("systolic blood pressure");
  await expect(page.getByTestId("model-score")).toHaveText(fmtScore(score(tier0, { ...PRESETS[1].p, sbp: null }).probability));
});

test("typing a value updates the score; invalid text is rejected", async ({ page }) => {
  await page.getByRole("button", { name: /^Pattern A/ }).click();
  const age = page.locator("#in-age");
  await age.fill("70");
  await age.press("Enter");
  await expect(page.getByTestId("model-score")).toHaveText(fmtScore(score(tier0, { ...PRESETS[0].p, age: 70 }).probability));
  await age.fill("");
  await age.press("Enter");
  await expect(age).toHaveValue("70");
  await age.fill("150");
  await age.press("Enter");
  await expect(age).toHaveValue("79"); // clamped to the model's 40–79 range
});

test("out-of-range inputs are flagged", async ({ page }) => {
  const sbp = page.locator("#in-sbp");
  await sbp.fill("230");
  await sbp.press("Enter");
  await expect(page.locator("main")).toContainText("Outside the bulk of the training data");
});

test("patterns can be pinned and compared, then cleared", async ({ page }) => {
  await page.getByRole("button", { name: /^Pattern A/ }).click();
  await page.getByRole("button", { name: "Pin current pattern" }).click();
  await page.getByRole("button", { name: /^Pattern D/ }).click();
  await page.getByRole("button", { name: "Pin current pattern" }).click();
  const rows = page.getByRole("table", { name: /Pinned input patterns/ }).locator("tbody tr");
  await expect(rows).toHaveCount(2);
  await expect(rows.nth(1)).toContainText("39%");
  await page.getByRole("button", { name: "Clear" }).click();
  await expect(rows).toHaveCount(0);
});

test("the explorer never sends inputs over the network", async ({ page }) => {
  const posts: string[] = [];
  page.on("request", (r) => { if (r.method() !== "GET") posts.push(`${r.method()} ${r.url()}`); });
  for (const p of PRESETS) await page.getByRole("button", { name: new RegExp(`^${p.label}`) }).click();
  await page.locator("#in-age").fill("66");
  await page.locator("#in-age").press("Enter");
  expect(posts).toEqual([]);
});
