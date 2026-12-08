// Parity between the in-browser engine and the frozen scikit-learn pipeline.
// Run: node --experimental-strip-types --test tests/   (see package.json)
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { score, contributions, percentileOf, shiftOdds } from "../src/lib/v2/engine.ts";

const read = (p) => JSON.parse(fs.readFileSync(new URL(p, import.meta.url), "utf8"));
const model = read("../src/data/v2/model-lr.json");
const fixtures = read("../src/data/v2/parity-fixtures.json");

test("engine reproduces scikit-learn on every fixture (both tiers)", () => {
  assert.ok(fixtures.cases.length >= 400);
  let worst = 0;
  for (const c of fixtures.cases) {
    for (const tier of ["tier0_office", "tier1_labs"]) {
      const got = score(model.tiers[tier], c.input).probability;
      const diff = Math.abs(got - c[`expected_${tier}`]);
      worst = Math.max(worst, diff);
      assert.ok(diff < fixtures.tolerance, `${tier} diff ${diff}`);
    }
  }
  assert.ok(worst < 1e-12, `worst diff ${worst}`);
});

test("missing values are imputed and flagged, not treated as zero", () => {
  const m = model.tiers.tier0_office;
  const s = score(m, { age: 60, male: 1, sbp: null, bmi: 27, bp_med: 0, smoker: 0, diabetes: 0 });
  assert.deepEqual(s.imputed, ["sbp"]);
  const ind = s.terms.find((t) => t.column === "cont__missingindicator_sbp");
  assert.ok(ind && ind.value > 0);
});

test("contributions sum exactly to the score difference from the reference", () => {
  const m = model.tiers.tier1_labs;
  const ref = { age: 50, male: 0, sbp: 120, bmi: 25, total_chol: 200, hdl: 50, hba1c: 5.5, bp_med: 0, smoker: 0, diabetes: 0 };
  const p = { age: 71, male: 1, sbp: 165, bmi: null, total_chol: 260, hdl: 35, hba1c: 7.1, bp_med: 1, smoker: 1, diabetes: 0 };
  const c = contributions(m, p, ref);
  const sum = c.items.reduce((a, i) => a + i.delta, 0);
  assert.ok(Math.abs(c.referenceLogit + sum - c.logit) < 1e-12);
});

test("older age raises the score, all else equal (sanity of signs)", () => {
  const m = model.tiers.tier0_office;
  const base = { male: 0, sbp: 130, bmi: 27, bp_med: 0, smoker: 0, diabetes: 0 };
  assert.ok(score(m, { ...base, age: 75 }).probability > score(m, { ...base, age: 45 }).probability);
});

test("percentile and odds helpers behave at the edges", () => {
  const pct = model.tiers.tier0_office.reference_population.percentiles;
  assert.equal(percentileOf(0, pct), 0.5);
  assert.equal(percentileOf(0.99, pct), 99.5);
  const mid = percentileOf(pct[49], pct);
  assert.ok(mid >= 49 && mid <= 51);
  assert.ok(Math.abs(shiftOdds(0.5, 1) - 0.5) < 1e-15);
  assert.ok(shiftOdds(0.1, 1.86) > 0.1);
});

import { transform, summarize, reliability } from "../src/lib/v2/bin-metrics.ts";
const bins = read("../src/data/v2/calibration-bins.json");
const studies = read("../src/data/v2/studies.json");

test("binned metrics approximate the exact record-level results", () => {
  const exact = studies.r2.cohorts.nhanes3.models["logreg__tier0_office__all"];
  const s = summarize(transform(bins.arms.nhanes3_primary_raw.bins));
  assert.equal(s.n, exact.n);
  assert.equal(s.events, exact.events);
  assert.ok(Math.abs(s.auc - exact.roc_auc) < 0.01, `auc ${s.auc} vs ${exact.roc_auc}`);
  assert.ok(Math.abs(s.oe - exact.o_e) < 0.02, `oe ${s.oe} vs ${exact.o_e}`);
  assert.ok(Math.abs(s.brier - exact.brier) < 0.002);
  assert.ok(Math.abs(s.logLoss - exact.log_loss) < 0.005);
  const r = reliability(transform(bins.arms.nhanes3_primary_raw.bins));
  assert.ok(r.points.length >= 8);
});

test("a pure intercept shift never changes the binned AUC", () => {
  const b = bins.arms.temporal_logreg_tier0.bins;
  const a0 = summarize(transform(b)).auc;
  const a1 = summarize(transform(b, 0.62, 1)).auc;
  assert.ok(Math.abs(a0 - a1) < 1e-12);
});
