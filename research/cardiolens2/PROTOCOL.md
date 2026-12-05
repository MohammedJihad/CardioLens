# CardioLens 2.0 — Pre-registered research protocol

**Status:** frozen before any data download or model fit (2026-12-05).
Its SHA-256 is recorded in `PROTOCOL.sha256` at freeze time; any later change must
be logged in "Deviations" at the bottom with a reason. Results may not change the
outcome, splits, metrics or selection rule defined here.

Independence from the frozen CardioLens 1.x model: nothing in this directory
imports, loads or modifies `models/`, `src/` training code or `reports/`.

---

## 1. Questions

- **Q1 (scale).** With tens of thousands of *independent* people instead of 302,
  which model family gives the best probabilistic predictions, judged on a
  temporally separate validation set?
- **Q2 (feature availability).** How much is lost by using only information
  available *before* any laboratory or advanced cardiac test?
- **Q3 (reliability).** Are the models calibrated, over-confident, stable across
  sexes/ages/ethnic groups, and does imbalance handling harm calibration?
- **Q4 (CardioLens 1.x data).** On the 920-patient UCI four-site data, what is the
  effect of excluding catheterisation/imaging-derived features (`ca`, `thal`,
  `slope`, `oldpeak`, `exang`, `thalach`) under leave-one-site-out validation?

## 2. Data

### Study A — primary: NHANES 1999–2008 + 2019 public-use linked mortality
- Source: CDC/NCHS. Public-use files are federal public-domain data; cite per the
  NHANES citation guidance. Mortality: *2019 Public-Use Linked Mortality Files*
  (follow-up to 31 Dec 2019). NCHS perturbs some public-use mortality fields to
  protect confidentiality — stated as a limitation.
- Cycles 1999–2000 … 2007–2008 (five cycles) so that every participant has
  ≥ 10 years of potential follow-up.
- **Population (primary prevention):** age 40–79 at exam; mortality-eligible
  (ELIGSTAT = 1); examined (follow-up from exam, PERMTH_EXM); **no self-reported
  prior coronary heart disease, angina, heart attack, heart failure or stroke**
  (MCQ160B/C/D/E/F = 1 → excluded).
- **Outcome:** cardiovascular death within 120 months of the exam:
  MORTSTAT = 1 and UCOD_LEADING ∈ {001 heart disease, 005 cerebrovascular} and
  PERMTH_EXM ≤ 120. Death from other causes within 10 years → outcome 0 (competing
  event; the target is the absolute 10-year risk of CVD death). Any record with
  fewer than 120 months of follow-up while alive is excluded (should not occur).
- **Predictors — two pre-specified tiers (race/ethnicity is NOT a predictor):**
  - *Tier 0 "office / no-lab":* age, sex, mean systolic BP (all valid readings),
    on BP-lowering medication, current smoker, diagnosed diabetes, BMI.
  - *Tier 1 "+ standard labs":* Tier 0 + total cholesterol, HDL cholesterol, HbA1c.
- **Missing data:** missing predictors imputed inside the model pipeline
  (median / most frequent, fitted on training folds only) with missing-indicator
  columns. A complete-case sensitivity analysis is reported.
- **Split (temporal, fixed in advance):**
  - Development: cycles 1999–2000, 2001–2002, 2003–2004.
  - Temporal validation: cycles 2005–2006, 2007–2008 — **used once**, after the
    model has been selected on development data only.
- Survey weights are not used for model fitting (prediction, not prevalence
  estimation); this is stated as a limitation.

### Study B — secondary: UCI Heart Disease, four sites (n = 920)
Cleveland (Kaggle copy, mapped back to UCI codes via the corrected schema),
Hungarian, VA Long Beach, Switzerland. Leave-one-site-out. Feature sets:
*full-13* vs *pre-test-7* (age, sex, chest-pain type, resting BP, cholesterol,
fasting blood sugar, resting ECG). Cholesterol zeros treated as missing.
This study is about feature availability and transportability, not about
building a usable model (n is far too small, and the cohorts are from the 1980s).

## 3. Models (identical preprocessing per tier)

1. Logistic regression (L2, C tuned)
2. Logistic regression with restricted cubic / natural splines for continuous
   predictors (4 knots)
3. Random forest
4. XGBoost
5. LightGBM
6. CatBoost
7. Reference: constant model (the development prevalence) — for scaled Brier.

Hyperparameters: small pre-declared grids, tuned by inner 3-fold CV on
**development data only**, optimising log loss. Early stopping uses inner folds
only. Seeds fixed (42).

**Imbalance arms (Q3):** for LR and LightGBM, an additional `class_weight=
"balanced"` arm. **No SMOTE/undersampling in the primary analysis** — resampling
changes the base rate the model learns and is expected to destroy calibration;
the balanced arm exists to measure that cost.

**Calibration arms:** each model's raw probabilities; plus Platt (sigmoid)
recalibration fitted with internal 5-fold CV on development data. Isotonic is
not used as a primary arm (unstable with few events), but is reported for LR.

## 4. Metrics (all reported for every model; none alone decides)

- Discrimination: ROC-AUC (bootstrap 95% CI, 1000 resamples), PR-AUC (average
  precision; prevalence shown as its baseline).
- Overall probabilistic accuracy: **log loss** (primary), Brier, scaled Brier
  (1 − Brier/Brier_null).
- Calibration: calibration-in-the-large (observed/expected ratio, intercept),
  calibration slope (logistic recalibration), ICI (integrated calibration index,
  loess-free binned version with 10 quantile bins = ECE), reliability curve.
- Over-confidence: share of predictions above 0.5 and above 0.3, observed event
  rate in the top decile vs mean predicted in that decile.
- Clinical utility (illustrative, not clinical): net benefit at thresholds 5%,
  7.5%, 10% and 20%; sensitivity/specificity at 7.5%.
- Fairness/stability: AUC and O/E by sex, age band (40–59, 60–79) and NHANES
  race/ethnicity group.
- Accuracy is reported for completeness only and is never used for selection
  (with ~5% prevalence the constant model scores ~95%).

## 5. Selection rule (decided now)

1. Compare models on **development data** by repeated stratified 5-fold CV
   (5 repeats), outer folds identical for every model.
2. Primary criterion: mean CV log loss. Paired comparison against the best
   model across the 25 folds.
3. Among models whose mean log loss is within **one standard error** of the best,
   choose the **simplest**: LR < spline-LR < CatBoost < LightGBM < XGBoost < RF.
4. Gate: the chosen model must have CV calibration slope in [0.8, 1.2] and
   O/E in [0.8, 1.25]; otherwise the next model in the 1-SE set is chosen, and if
   none passes, the best model **with Platt recalibration** is re-examined.
5. Only then evaluate on the temporal validation set, once, and report all models
   (not only the winner). A model is not adopted if its temporal-validation AUC
   CI or calibration is materially worse than in development — that becomes a
   finding, not something to tune away.

## 6. What would change the direction of the project

- If Tier 0 performs within ΔAUC ≤ 0.02 and similar calibration to Tier 1, the
  product should centre on a no-lab model (widest access).
- If gradient boosting does not beat (spline) LR beyond the 1-SE rule, the
  product should use the regression model (transparent, exportable to the
  browser, auditable coefficients).

## 7. Limitations declared in advance

US population; self-reported CVD history for exclusion; public-use mortality
perturbation; cause-of-death misclassification; competing risks handled by the
binary-at-10-years definition rather than a Fine–Gray model; no external
(non-NHANES) validation in this phase; outcome is CVD *death*, not CVD events
(non-fatal MI/stroke are not observed in public-use data).

---

## Deviations
(Entries below were added after the freeze, each with its reason.)

1. **2026-12-05 — smoke test.** A `--quick` run (1×5 CV) executed the whole
   pipeline, including the temporal-validation step, purely to check the code
   ran. Its validation outputs were deleted **without being opened**; only the
   console line "selected: logreg / logreg" (a development-CV result) was seen.
   No grid, rule or metric was changed afterwards.
2. **Spline basis.** sklearn has no natural/restricted cubic spline; the
   spline-LR arm uses cubic B-splines (4 knots) with linear extrapolation beyond
   the boundary knots, which plays the same role. Decided before any result.
3. **Study B** skips the spline-LR arm (n ≤ 920 per training set; decided before
   running Study B).
