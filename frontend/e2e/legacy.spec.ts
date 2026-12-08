import { test, expect, type Page } from "@playwright/test";
import { ERROR_COPY } from "../src/lib/api";
import { hydrated } from "./helpers";

// The legacy 1.x demo talks to a separate FastAPI service. Tests mock it so CI
// never depends on the (sleeping) free-tier host.
const PREDICTION = {
  model_score: 0.75, score_band: "High model score", default_threshold: 0.5, above_default_threshold: true,
  selected_threshold: 0.2, model: "random_forest", disclaimer: "Educational ML demo, not medical advice.",
  top_positive_factors: [
    { feature: "Slope of ST segment", direction: "up", magnitude: 0.262 },
    { feature: "Thalassemia result", direction: "up", magnitude: 0.205 },
  ],
  top_negative_factors: [{ feature: "Chest pain type", direction: "down", magnitude: 0.239 }],
};

async function mockPredict(page: Page, status: number, body: unknown) {
  await page.route("**/predict", (route) =>
    route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body),
      headers: { "access-control-allow-origin": "*" } }));
}

test("a preset is scored and explained; the thal label is corrected", async ({ page }) => {
  await mockPredict(page, 200, PREDICTION);
  let sent: Record<string, unknown> | null = null;
  page.on("request", (r) => { if (r.url().endsWith("/predict")) sent = r.postDataJSON(); });
  await page.goto("/legacy/try");
  await hydrated(page);
  await page.getByRole("button", { name: "High model score" }).click();
  await expect(page.locator("main")).toContainText("0.75");
  await expect(page.locator("main")).toContainText("Above the 0.20 threshold");
  await expect(page.locator("main")).toContainText("Thallium test result — pushed the score up");
  await expect(page.locator("main")).not.toContainText("Thalassemia");
  expect(sent).not.toBeNull();
  expect(Object.keys(sent!).sort()).toEqual(
    ["age", "ca", "chol", "cp", "exang", "fbs", "oldpeak", "restecg", "sex", "slope", "thal", "thalach", "trestbps"]);
});

for (const [status, kind] of [[500, "server"], [429, "busy"], [422, "validation"]] as const) {
  test(`API ${status} shows the calm "${kind}" message`, async ({ page }) => {
    await mockPredict(page, status, { detail: "x" });
    await page.goto("/legacy/try");
    await hydrated(page);
    await page.getByRole("button", { name: "High model score" }).click();
    await expect(page.locator("main")).toContainText(ERROR_COPY[kind]);
  });
}

test("a malformed API response is rejected, not rendered", async ({ page }) => {
  await mockPredict(page, 200, { ...PREDICTION, model_score: 7 });
  await page.goto("/legacy/try");
  await hydrated(page);
  await page.getByRole("button", { name: "High model score" }).click();
  await expect(page.locator("main")).toContainText(ERROR_COPY.server);
});

test("an unreachable API shows the waking-up message", async ({ page }) => {
  await page.route("**/predict", (route) => route.abort("connectionrefused"));
  await page.goto("/legacy/try");
  await hydrated(page);
  await page.getByRole("button", { name: "High model score" }).click();
  await expect(page.locator("main")).toContainText(ERROR_COPY.unreachable);
});

test("submitting an empty form shows field validation and sends nothing", async ({ page }) => {
  let calls = 0;
  await page.route("**/predict", (route) => { calls++; return route.abort(); });
  await page.goto("/legacy/try");
  await hydrated(page);
  await page.getByRole("button", { name: "See the model score" }).click();
  await expect(page.locator("main")).toContainText(/Enter a value in 18.110 for Age/);
  expect(calls).toBe(0);
});
