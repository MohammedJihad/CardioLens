// Checks on the BUILT site (run `npm run build` first). Covers the CLAUDE.md rules:
// banned wording never rendered, every internal link resolves, no broken data bindings,
// and the 2.0 snapshot stays consistent with its source result files.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const APP = fileURLToPath(new URL("../.next/server/app/", import.meta.url));
const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));
const html = walk(APP).filter((f) => f.endsWith(".html"));
const route = (f) => "/" + path.relative(APP, f).split(path.sep).join("/").replace(/\.html$/, "").replace(/^index$/, "").replace(/\/index$/, "");
const text = (s) => s.replace(/<script[\s\S]*?<\/script>/g, " ").replace(/<style[\s\S]*?<\/style>/g, " ").replace(/<[^>]+>/g, " ").replace(/&[a-z#0-9]+;/gi, " ").replace(/\s+/g, " ");

const BANNED = [
  /\bdiagnos(is|es|tic)\b/i, /\bdisease probability\b/i, /\bsick\b/i, /\bhealthy\b/i,
  /\byou have heart disease\b/i, /\byou are safe\b/i, /\bmedical decision\b/i,
  /\bpatient is (positive|negative)\b/i, /\bclinically validated\b/i, /\bmedical-grade\b/i,
  /\breal-world clinical tool\b/i,
];

test("site was built", () => {
  assert.ok(html.length >= 15, `only ${html.length} HTML pages found in ${APP}`);
});

test("no banned wording is rendered on any page", () => {
  for (const f of html) {
    const t = text(fs.readFileSync(f, "utf8"));
    for (const re of BANNED) {
      const m = t.match(re);
      assert.ok(!m, `${route(f)} renders banned wording "${m?.[0]}" — …${m ? t.slice(Math.max(0, m.index - 60), m.index + 60) : ""}…`);
    }
  }
});

test("no page renders a broken data binding", () => {
  for (const f of html) {
    const t = text(fs.readFileSync(f, "utf8"));
    for (const bad of [/\bNaN\b/, /\bundefined\b/, /\[object Object\]/, /\bInfinity\b/]) {
      assert.ok(!bad.test(t), `${route(f)} renders "${t.match(bad)?.[0]}"`);
    }
  }
});

test("every internal link points at a built page or a declared redirect", () => {
  const routes = new Set(html.map(route));
  const redirects = new Set(["/try", "/results", "/external", "/thresholds", "/transparency", "/evidence"]);
  const broken = [];
  for (const f of html) {
    for (const [, href] of fs.readFileSync(f, "utf8").matchAll(/<a\b[^>]*?\shref="(\/[^"#?]*)/g)) {
      const p = href.replace(/\/$/, "") || "/";
      if (p.startsWith("/_next") || p.startsWith("/favicon")) continue;
      if (!routes.has(p) && !redirects.has(p)) broken.push(`${route(f)} → ${href}`);
    }
  }
  assert.deepEqual(broken, []);
});

test("every page has exactly one h1, a title and a description", () => {
  for (const f of html) {
    const s = fs.readFileSync(f, "utf8");
    if (route(f).startsWith("/_")) continue;
    assert.equal((s.match(/<h1[\s>]/g) ?? []).length, 1, `${route(f)} h1 count`);
    assert.match(s, /<title>[^<]{5,}<\/title>/, `${route(f)} title`);
    assert.match(s, /<meta name="description" content="[^"]{20,}"/, `${route(f)} description`);
  }
});

const read = (p) => JSON.parse(fs.readFileSync(new URL(p, import.meta.url), "utf8"));
test("2.0 snapshot labels and gates match the research result files", () => {
  const studies = read("../src/data/v2/studies.json");
  const r2 = read("../../research/cardiolens2/results/r2_results.json");
  const a = read("../../research/cardiolens2/results/study_a_results.json");
  assert.deepEqual(studies.r2.cohorts.nhanes3.gates, JSON.parse(JSON.stringify(r2.cohorts.nhanes3.gates, (k, v) => (typeof v === "number" ? +v.toFixed(5) : v))));
  const prim = r2.cohorts.nhanes3.models["logreg__tier0_office__all.joblib"];
  assert.equal(studies.r2.cohorts.nhanes3.models.logreg__tier0_office__all.roc_auc, +prim.roc_auc.toFixed(5));
  assert.equal(studies.study_a.selection.tier0_office.selected, a.selection.tier0_office.selected);
  const fmt = fs.readFileSync(new URL("../src/lib/v2/format.ts", import.meta.url), "utf8");
  for (const [k, v] of Object.entries(studies.labels)) assert.ok(fmt.includes(`${k}: "${v}"`), `label ${k}`);
});

test("exported coefficients are the ones in the frozen-model folder", () => {
  const site = read("../src/data/v2/model-lr.json");
  for (const t of ["tier0_office", "tier1_labs"]) {
    const src = read(`../../research/cardiolens2/results/r2_frozen_models/logreg__${t}__coefficients.json`);
    assert.deepEqual(site.tiers[t].coef, src.coef);
    assert.equal(site.tiers[t].intercept, src.intercept);
    const manifest = read("../../research/cardiolens2/results/r2_frozen_models/MANIFEST.json");
    assert.equal(site.tiers[t].model_sha256, manifest.models[`logreg__${t}__all.joblib`].sha256);
  }
});
