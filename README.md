# CardioLens 2.0 — a research lens on cardiovascular risk models

**Live site:** https://mohammedjihad.github.io/CardioLens/ · **Code:** https://github.com/MohammedJihad/CardioLens

CardioLens is an open, pre-registered machine-learning research platform built on
public US survey data (NHANES, CDC/NCHS) and the UCI Heart Disease data. It pairs
a transparent logistic-regression model that runs **entirely in the browser** with
interactive labs. The labs show what the model can and cannot carry across time:
model comparison, calibration, transportability across three eras, and fairness.

> **Educational research platform. Not medical advice and not a clinical tool.**
> Model scores on historical public research data; explanations are model-based
> associations, not causes.

![CardioLens 2.0 home — one frozen model, three eras](docs/screenshots/home-light.png)

## The headline: ranking travels, probabilities drift

The primary model is an L2 logistic regression on seven office measures:
- age, sex and systolic blood pressure;
- blood-pressure medication, current smoking and diagnosed diabetes;
- BMI.

It was developed on 11,937 NHANES 1999–2008 adults (ages 40–79, no prior
cardiovascular disease). The outcome is cardiovascular death within 10 years in
the 2019 public-use linked mortality files.

Each evaluation below was run once, under protocols whose SHA-256 was frozen
before any data was downloaded.

| Evaluation | People / deaths | ROC-AUC (95% CI) | Observed / expected | Calibration slope |
|---|---|---|---|---|
| Temporal validation, 2005–08 (model fitted on 1999–2004) | 5,163 / 149 | 0.793 (0.762–0.821) | 0.96 | 0.94 |
| **External, NHANES III 1988–94** | 7,500 / 392 | **0.808 (0.790–0.826)** | **1.76** (1.59–1.91) | 1.08 |
| External, NHANES 2009–10 (9-year horizon) | 3,125 / 61 | 0.798 (0.746–0.850) | 0.67 (0.51–0.85) | 1.02 |

What the evaluations showed:
- **Ranking transferred** across 22 years of data.
- **The absolute level of risk did not transfer.** Deaths in 1988–94 exceeded what
  a 1999–2008 model expects; the measured drift is odds ×1.86, and the protocol
  predicted this direction in writing. 2009–10 came in lower.
- Under the pre-registered R2 gates, the model is **adopted for ranking and
  relative risk** (gates G1, G2b and G3 passed). Absolute risk is only shown
  labelled as anchored to 1999–2008.

Other findings, each traceable to a result file:
- **Simplest model wins.** Six families were compared: LR, spline LR, random
  forest, XGBoost, LightGBM and CatBoost. In the pre-registered 1-SE plus
  simplicity rule, no flexible model beat logistic regression on temporal
  validation.
- **Labs add nothing.** Total cholesterol, HDL and HbA1c changed the temporal
  AUC by −0.005 to +0.009 (95% CI), so the product model uses office measures only.
- **"Balancing" breaks calibration.** Class-weighted LR predicted a mean risk of
  0.354 against an observed 0.029.
- **Fairness signal.** In two eras, women's risk was under-estimated relative to
  men's. Within ages 60–79 the AUC falls to about 0.69.

## Features

| | |
|---|---|
| **Model explorer** | Score a research-style input pattern in the browser. It shows a model-based log-odds explanation, the pattern's percentile among 1999–2008 participants (overall and by age band) and an era lens. You can pin and compare patterns. Nothing you enter leaves the device. |
| **Model comparison** | Six families × two feature tiers × three eras, with bootstrap CIs. Shows the pre-registered selection table and paired differences against LR. |
| **Calibration lab** | An over-confidence simulator on real predictions: AUC never moves while log loss, Brier and the reliability curve react. Also shows the cost of class balancing and calibration metrics for every family. |
| **Transportability lab** | The three-era signature figure, an interactive baseline dial, dataset shift, cross-fitted recalibration, the R2 gate table, and the 1.x / UCI four-site results. |
| **Fairness & robustness** | Subgroup AUC and O/E with sample sizes and CIs. Sensitivity checks: complete cases, survey weights, development-only fit, lab tier. |
| **Data explorer** | Seven cohorts from 1981 to 2010: distributions, missingness, participant flow, licences. |
| **Research library** | Model card, data card, protocols, reports, machine-readable results, reproduction files, correction log and references. |
| **Legacy 1.x** | The original Cleveland random forest, the category-encoding bug an audit found, the correction, and the live 1.x demo. |

<table><tr>
<td><img src="docs/screenshots/explorer.png" alt="Model explorer" /></td>
<td><img src="docs/screenshots/calibration.png" alt="Calibration lab" /></td>
</tr><tr>
<td><img src="docs/screenshots/transportability.png" alt="Transportability lab" /></td>
<td><img src="docs/screenshots/fairness.png" alt="Fairness lab" /></td>
</tr></table>

## Scientific integrity

- **Pre-registration.** `research/cardiolens2/PROTOCOL.md` (Study A) and
  `PROTOCOL_R2.md` were hashed before data download. Every later change is a
  logged deviation.
- **One look at validation data.** Models were serialised and hashed before the
  external files existed on disk. `r2_evaluate.py` refuses to run if the protocol
  or any model hash differs.
- **No hand-typed numbers on the site.** `research/cardiolens2/export_site_data.py`
  is the only path from result files to `frontend/src/data/v2/`. Tests check
  that the snapshot matches the source files.
- **Browser = Python.** The TypeScript engine reproduces scikit-learn on 403
  cases. The worst difference is below 1e-12; the test tolerance is 1e-9.
- **No record-level data published.** The site ships aggregated histograms,
  percentiles and binned predictions only.
- **History preserved.** The 1.x model, data and internal results are unchanged,
  and `quality/verify_frozen.py` checks 86 files. Superseded outputs are archived.

## Architecture

```
research/cardiolens2/        Python: protocols, cohort builders, Study A/B, R2, export to site
  results/                   machine-readable results, figures, frozen R2 models (+ SHA-256 manifest)
frontend/                    Next.js 15 (App Router, fully static), TypeScript, Tailwind
  src/lib/v2/engine.ts       logistic-regression engine (imputation → scaling → LR), parity-tested
  src/lib/v2/bin-metrics.ts  live AUC / Brier / log loss / reliability from binned predictions
  src/components/v2/         hand-built accessible SVG charts and lab instruments
  src/data/v2/               snapshot generated from research results
  tests/                     parity, built-site (banned wording, links, h1/meta), data consistency
  e2e/                       Playwright browser tests: every page, labs, explorer vs engine, legacy API (mocked),
                             axe WCAG 2.2 AA in light and dark, mobile layout
api/                         FastAPI service for the legacy 1.x demo only (stateless, rate-limited)
src/ models/ reports/ data/  CardioLens 1.x — frozen
```

- **Static first.** Every 2.0 page is pre-rendered at build time, with 103–124 kB
  of JavaScript on first load. The 2.0 model needs no server.
- **Hosting.** The live site is a static export on **GitHub Pages**, deployed by
  `.github/workflows/pages.yml` after the full verify gate. The same code also
  builds on Vercel, with server-side redirects and headers. The 1.x FastAPI demo
  runs separately on Render (free tier); if it is asleep, only `/legacy/try` waits.

## Run and reproduce

```bash
# website
cd frontend && npm ci && npm run verify && npm run dev
npm run test:e2e    # browser tests (uses your installed Google Chrome; run after `npm run build`)

# research (Python 3.12, scikit-learn 1.8.0)
pip install -r requirements.txt "scikit-learn==1.8.0" xgboost lightgbm catboost
python quality/verify_frozen.py && pytest
```

Full instructions are in [REPRODUCE.md](REPRODUCE.md): data download with
checksums, Study A, Study B, R2 and the site export. Deployment is covered in
[docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

## Project evolution

| Version | What happened |
|---|---|
| 1.0 (2026-06) | Random forest + isotonic calibration on 303 Cleveland patients; external test on three UCI sites; educational website. |
| 1.1 (2026-12) | An independent audit found a UCI→training category-encoding bug. External results were regenerated and the originals archived ([correction record](docs/evolution/CORRECTION_2026-12.md)). The API was hardened and the dossier corrected. |
| 2.0 research | Pre-registered NHANES study: six model families, two feature tiers, temporal validation, UCI leave-one-site-out ([report](research/cardiolens2/REPORT_AR.md)). |
| 2.0 R2 | Pre-registered external validation on NHANES III and 2009–10; adoption gates ([R2 report](research/cardiolens2/REPORT_R2_AR.md)). |
| 2.0 platform | In-browser model explorer and five research labs; the 1.x site moved to `/legacy`. See [CHANGELOG.md](CHANGELOG.md). |

## Limitations

- **US data only.** No validation outside the United States, and no non-fatal events.
- **Public-use mortality data.** NCHS perturbs some fields, and before 1999
  causes of death were ICD-9 coded.
- **Exclusions differ by era.** The prior-CVD exclusion is narrower in NHANES III.
- **Era-anchored probabilities.** Absolute risks belong to 1999–2008.
- **Age drives ranking.** Within older ages, ranking is modest (AUC about 0.69).
- **Not deployable.** This is not a clinical tool and must not be used for any
  individual's care.

## Data and licence

- **NHANES and the Linked Mortality Files.** US federal public domain (CDC/NCHS).
  Raw files are not redistributed; download scripts record SHA-256 checksums.
- **UCI Heart Disease** (Janosi, Steinbrunn, Pfisterer, Detrano). CC BY 4.0,
  doi:10.24432/C52P4X.
- **Code.** MIT licence (see [LICENSE](LICENSE)).
