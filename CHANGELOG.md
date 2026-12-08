# Changelog

## 2.0.1 — Automated browser tests (December 2026)
- Playwright end-to-end suite (96 tests) in CI and in the GitHub Pages deploy gate:
  - every route, desktop and mobile: renders, no console or network errors, no horizontal overflow;
  - lab interactions; explorer scores checked against the engine and the frozen Python value;
  - legacy demo against a mocked API (success, 422/429/500, malformed and unreachable);
  - keyboard navigation, theme persistence, reduced motion;
  - axe WCAG 2.2 AA in light and dark.
- Fixes found by the suite:
  - accessible name of the home link;
  - contrast of the dark-mode primary button, amber figures, the legacy banner link and confusion-matrix cells;
  - links inside text are now underlined;
  - invalid `<dl>` content;
  - grid columns stretched by wide tables on mobile;
  - visually-hidden tables overflowing;
  - missing site icon (404 on every page).

## 2.0.0 — CardioLens 2.0 platform (December 2026)
### Added
- In-browser model explorer for the pre-registered NHANES logistic regression: percentiles by age band, a model-based log-odds explanation, an era lens and pattern comparison. Nothing is sent or stored.
- Research labs: Model comparison, Calibration (over-confidence simulator, class-imbalance arms), Transportability (three-era figure, baseline dial, R2 gates), Fairness & robustness.
- Data explorer (seven cohorts, distributions, missingness, participant flow, licences) and Research library (model card, data card, protocols, reports, references).
- Legacy 1.x story page with the encoding-correction before/after; 1.x pages moved under `/legacy` with permanent redirects.
- `research/cardiolens2/export_site_data.py`, the single path from result files to the website snapshot (`frontend/src/data/v2/`).
- Tests:
  - browser ↔ scikit-learn parity on 403 cases;
  - binned-metric accuracy;
  - built-site checks: banned wording, internal links, one `h1` plus title and description per page, no `NaN`/`undefined` rendered;
  - snapshot ↔ result-file consistency.
- ESLint (Next.js config), CI workflow (Python + website), security headers, 404 and error pages, README screenshots.

### Research
- Study A (pre-registered): NHANES 1999–2008, six model families × two tiers. Logistic regression was selected; labs add nothing; class balancing destroys calibration.
- Study B: UCI four sites, leave-one-site-out; `ca`/`thal` add nothing transportable.
- R2 (pre-registered): NHANES III (AUC 0.808, O/E 1.76) and NHANES 2009–10 (AUC 0.798, O/E 0.67). Adopted for ranking and relative risk; absolute risk is era-anchored.

## 1.1.0 — Correction and hardening (December 2026)
- UCI→training category mapping corrected; external validation regenerated; originals archived.
- API protection (rate limit, body cap, security headers, `/ready`), load and concurrency tests, corrected dossier PDF, frozen-file guard.

## 1.0.0 — CardioLens 1.x (June 2026)
- Random forest + isotonic calibration on UCI Cleveland (Kaggle copy); FastAPI service; educational website.
