# CardioLens 2.0 — R2 pre-registered external validation protocol

**Status:** frozen before any NHANES III or NHANES 2009–2010 data file is
downloaded and before the final models are fitted (2026-12-06). Only CDC's
NHANES III *layout* files (`adult.sas`, `exam.sas`, `lab.sas`, variable names
and column positions, no data) were read to write §3. The SHA-256 of this file
(computed on LF-normalised bytes) is recorded in `PROTOCOL_R2.sha256`. Later
changes go in "Deviations" with a reason. Results may not change the models,
outcome, metrics or gates defined here.

Parent protocol: `PROTOCOL.md` (Study A). Everything not restated here
(metrics code, bootstrap settings, seed 42) is inherited unchanged.
Independence: nothing here loads or modifies the frozen CardioLens 1.x model.

---

## 1. Question

Does the CardioLens 2.0 candidate model, developed on NHANES 1999–2008 and
**never fitted or tuned on the cohorts below**, keep its discrimination and
calibration in (a) a different era and survey design (NHANES III, 1988–1994) and
(b) a later cycle (NHANES 2009–2010)? Do the adoption gates in `REPORT_AR.md` §8 pass?

## 2. Models under test (fixed before seeing any validation data)

**Primary model: logistic regression, tier 0 (office / no-lab).** This is
the product candidate, because Study A found that labs add nothing. **Secondary:**
- LR tier 1 (+ labs).
- Every other Study A family (spline-LR, RF, XGBoost, LightGBM, CatBoost) in
  both tiers, reported for completeness.
- The development-only LR fits (the exact objects evaluated in Study A's
  temporal validation), as a sensitivity analysis.

**Fitting.** Each model is refitted once on **all NHANES 1999–2008 participants**
(Study A development + temporal validation, n = 11,937). It uses the same
preprocessing and the **hyperparameters that Study A selected on development
data** (no new tuning):

| family | tier 0 | tier 1 |
|---|---|---|
| logreg | C = 10 | C = 1 |
| spline_logreg | C = 0.1 | C = 0.1 |
| random_forest | max_features = sqrt, min_samples_leaf = 20 | same |
| xgboost | lr 0.03, depth 2, 200 trees | same |
| lightgbm | lr 0.03, 4 leaves, 200 trees | same |
| catboost | depth 3, lr 0.03, 300 iterations | same |

The fitted models are serialised, with a SHA-256 for each, to
`results/r2_frozen_models/` **before** any validation file is downloaded. The
evaluation script loads only these files. The LR coefficients are also written
as JSON, because they are the artefact a browser product would ship.

## 3. Validation cohorts

### 3a. Primary: NHANES III (1988–1994) + 2019 public-use Linked Mortality File
The source is CDC/NCHS public-domain data: `adult.dat`, `exam.dat`, `lab.dat` and
`NHANES_III_MORT_2019_PUBLIC.dat`, with SHA-256 checksums recorded in a manifest.

| element | Study A (1999–2008) | NHANES III definition |
|---|---|---|
| age | RIDAGEYR (screener, years) | HSAGEIR (screener, years); keep 40–79 |
| sex | RIAGENDR | HSSEX (1 = male) |
| SBP | mean of valid MEC systolic readings | mean of valid MEC K1 systolic readings PEP6G1, PEP6H1, PEP6I1 |
| BP medication | BPQ050A = 1; 0 if BPQ020 answered | HAE5A = 1; 0 if HAE2 ∈ {1, 2} |
| current smoker | SMQ020 / SMQ040 | HAR1 = 2 → 0; HAR3 = 1 → 1; HAR3 = 2 → 0 |
| diabetes | DIQ010 (excludes pregnancy-only; borderline = 0) | HAD1 = 1, except pregnancy-only (HAD3 = 1 and HAD4 = 2) → 0 |
| BMI | BMXBMI | BMPBMI |
| total cholesterol | LBXTC | TCP (mg/dL) |
| HDL | LBDHDD / LBDHDL | HDP (mg/dL) |
| HbA1c | LBXGH | GHP (%) |
| race/ethnicity (audit only) | RIDRETH1 | DMARETHN (1 NH White, 2 NH Black, 3 Mexican American, 4 Other) |
| survey weight (secondary only) | — | WTPFEX6 |

**Coding.** The codes 1 = yes and 2 = no are used as above. Every other answer
(8 = blank or not applicable, 9 = don't know) becomes missing. NHANES III
"blank" sentinels are numeric fields whose value is 888, 8888 or 88888, or whose
value falls outside these plausible ranges:

| measure | plausible range |
|---|---|
| SBP | 60–300 |
| BMI | 10–90 |
| total cholesterol | 50–700 |
| HDL | 5–250 |
| HbA1c | 2–20 |

These values are set to missing and then imputed by the frozen pipeline, exactly
as in development.

**Population.** The cohort is built by these steps, in order, with each step's
count recorded in a flow table:
1. Age 40–79.
2. Eligible for mortality linkage (ELIGSTAT = 1).
3. Examined, i.e. PERMTH_EXM is present.
4. No self-reported doctor-diagnosed heart attack (HAF10), congestive heart
   failure (HAC1C) or stroke (HAC1D).
5. Alive with less than 120 months of follow-up → excluded.

*Known difference from Study A:* NHANES III has no "doctor told you had
CHD / angina" items. The Rose angina questionnaire is a symptom score, not a
diagnosis, so it is **not** used for exclusion. This is a limitation: a few
people with prior CHD who never had an MI may remain.

**Outcome.** This is identical to Study A: CVD death (UCOD_LEADING 001 or 005)
with PERMTH_EXM ≤ 120. Any other death counts as 0.

**Expectation stated in advance.** US age-adjusted CVD mortality fell
substantially between the early 1990s and the 2000s. The model is therefore
**expected to under-predict** in NHANES III (O/E > 1). If that happens, it is an
era-transportability finding, not a defect to tune away.

### 3b. Secondary: NHANES 2009–2010 (horizon 9 years)
- The same files and definitions as Study A (cycle F suffix), with the 2019 LMF.
- Follow-up ends on 2019-12-31, so the horizon is **108 months**:
  - The outcome is CVD death with PERMTH_EXM ≤ 108.
  - Anyone alive with < 108 months of follow-up is excluded.
- The model predicts 10-year risk, so O/E is expected to be slightly below 1 by
  construction. **Discrimination and calibration slope are the interpretable
  metrics here.** O/E is reported with that caveat.

## 4. Analysis (each cohort evaluated once)

1. **Raw predictions** of every frozen model. All `metrics.full` metrics are
   computed, with bootstrap 95% CIs (1000 resamples, seed 42) for ROC-AUC and
   log loss. Calibration slope and O/E also get bootstrap CIs.
2. **Recalibration-in-the-large (intercept only), primary and LR tier 1:**
   - The intercept is cross-fitted. NHANES III is split into two halves at
     random (seed 42, stratified on the outcome), and each half's intercept
     shift is estimated on the other half.
   - The calibration slope is reported on the cross-fitted predictions.
   - The intercept shift itself, as an odds ratio, is reported as "era
     calibration drift".
3. **Subgroups** (primary model, NHANES III):
   - Groups: sex, age band (40–59 / 60–79) and race/ethnicity.
   - For each group: AUC with bootstrap CI (500 resamples), raw O/E, and O/E
     after cross-fitted recalibration-in-the-large.
   - Groups with fewer than 5 events are not estimated.
4. **Survey-weighted point estimates** (NHANES III, WTPFEX6), primary model:
   weighted AUC and weighted O/E. These are descriptive only and carry no CI,
   because design-based variance is out of scope.
5. **Complete-case sensitivity:** the primary model on NHANES III participants
   with no missing predictor.
6. Paired bootstrap ΔAUC and Δlog loss, comparing every model with LR on the
   same tier, and tier 1 with tier 0 for LR.

**Deferred to R2b (not part of this registration):** Fine–Gray competing-risk
model, and the comparison with published equations (PCE/PREVENT).

## 5. Adoption gates (from REPORT_AR.md §8, made operational before any result)

All gates are judged on the **primary model in NHANES III**.

| gate | passes if |
|---|---|
| G1 discrimination | lower 95% CI bound of ROC-AUC ≥ 0.70 |
| G2a calibration as-is | raw O/E in [0.80, 1.25] **and** calibration slope in [0.80, 1.20] |
| G2b calibration after documented era recalibration | G2a fails on O/E only, and the calibration slope (cross-fitted) is in [0.80, 1.20] |
| G3 fairness | every subgroup with ≥ 20 events has O/E after recalibration-in-the-large in [0.67, 1.50]; any group outside the range requires a visible warning in the product (not a failure) |

**Verdicts, fixed now:**
- **G1 fails or the slope is outside [0.80, 1.20]:** not adopted. This is reported
  as a finding, and any new model needs a new protocol.
- **G1 and G2a pass:** adopted for the product phase (P1). The product gates on
  model card, wording and no-storage remain.
- **G1 and G2b pass:**
  - Adopted for **ranking and relative risk**.
  - Absolute risk may be shown only labelled as "anchored to US 1999–2008
    research data".
  - The product must state that absolute risk levels shift by era (the measured
    drift is shown).
- **NHANES 2009–2010:** supporting evidence only. A lower AUC CI bound < 0.70 or a
  slope outside [0.80, 1.20] there is reported prominently, but does not
  override the NHANES III verdict.

## 6. Limitations declared in advance

- Both validation cohorts are US NHANES, i.e. the same agency and a similar
  questionnaire. This is external in era and design, not in country.
- Public-use mortality data are perturbed.
- Before 1999, causes of death were coded in ICD-9 and NCHS harmonised them into
  UCOD_LEADING.
- The NHANES III exclusion of prior CVD is narrower (see §3a).
- 2009–2010 uses a 9-year horizon.
- No Jordanian or non-US data exist at this stage (that is P2).

---

## Deviations
(Entries below were added after the freeze, each with its reason.)

1. **2026-12-06 — evaluation code check before the single run.** `r2_evaluate.py`
   was smoke-tested on a 1,500-person sample of Study A *development* data (no
   validation cohort read). Before the run, the G2b code was corrected to the
   protocol wording ("fails on O/E only": raw slope must also be in range); the
   earlier draft would have let a raw slope outside the range pass via the
   recalibrated slope. No result had been seen. The evaluation then ran once.
2. **Cohort building** printed predictor means/missingness and the flow table
   (including event counts) before evaluation; no definition was changed after.
