# External Validation (Phase 5, corrected 2026-12)

_Educational and research use only. Outputs are **model scores**, not diagnoses; this is not a medical device and has had no clinical validation._

> **Correction notice.** The first version of this analysis translated the
> external cohorts' categorical codes (`cp`, `slope`, `thal`, `restecg`) into the
> training encoding incorrectly. The mapping was fixed in `src/schema.py` after
> record-level reconciliation with the original UCI file, and these results were
> regenerated with the **same frozen model**. The superseded outputs are kept in
> `reports/superseded/2026-12_external_encoding_bug/` for transparency. See
> `docs/evolution/CORRECTION_2026-12.md`.

The **deployed** calibrated model (Random Forest), trained only on Cleveland, is applied
unchanged to three further UCI cohorts collected in the same 1980s multi-centre
study (Detrano et al., 1989) — external sites, but not an independent study.
Missing values are imputed by the model's own pipeline using Cleveland statistics
(i.e. true deployment behaviour). Operating threshold = **0.2** (selected earlier
on Cleveland training out-of-fold).

Internal Cleveland test ROC-AUC for reference: **0.892** (Brier 0.137).

| cohort        |   n |   disease_rate |   mean_score |   ca_missing_% |   thal_missing_% |   roc_auc | roc_auc_ci     |   pr_auc |   brier |   sensitivity@0.2 |   specificity@0.2 |
|:--------------|----:|---------------:|-------------:|---------------:|-----------------:|----------:|:---------------|---------:|--------:|------------------:|------------------:|
| Hungarian     | 294 |          0.361 |        0.28  |             99 |               90 |     0.874 | [0.829, 0.916] |    0.808 |   0.15  |             0.906 |             0.596 |
| VA Long Beach | 200 |          0.745 |        0.437 |             99 |               83 |     0.723 | [0.643, 0.798] |    0.859 |   0.274 |             0.919 |             0.294 |
| Switzerland   | 123 |          0.935 |        0.501 |             96 |               42 |     0.739 | [0.588, 0.907] |    0.978 |   0.29  |             0.904 |             0.375 |

`mean_score` is calibration-in-the-large: if the model were calibrated for a
cohort, its average score would be close to that cohort's observed rate.

## What this shows
- **Ranking ability partly transfers.** External ROC-AUC: **0.874 (Hungarian)**, **0.723 (VA Long Beach)**, **0.739 (Switzerland)**, versus
  0.892 internally. It does not collapse to chance, but every cohort is lower
  and the intervals are wide.
- **Probabilities do not transfer.** Brier scores are 0.150–0.290 externally vs
  0.137 internally, and the average score misses each cohort's base rate
  (Hungarian: mean score 0.28 vs observed 0.36; VA Long Beach: mean score 0.44 vs observed 0.74; Switzerland: mean score 0.50 vs observed 0.94). Part of the Brier gap is mechanical — Brier depends on prevalence —
  but the calibration-in-the-large gap is a direct miscalibration signal.
- **Three causes are confounded and this analysis cannot separate them:**
  very different base rates; heavy missingness of the model's strongest inputs
  (`ca` missing 96–99%, `thal` missing 42–90%, imputed with Cleveland's
  mode); and different patient populations and acquisition protocols.
  Switzerland is small and almost entirely positive — read it with great caution.

## Honest conclusion
A single small, historical, single-centre model partly preserves ranking but not
probability calibration on new sites. Using it elsewhere would require, at
minimum, **local recalibration or retraining** on representative data using
features that are actually recorded there. This is a retrospective, educational
analysis — not a clinical validation.

→ `figures/external_auc_comparison.png`, `external_roc_curves.png`,
`external_missingness.png`.
