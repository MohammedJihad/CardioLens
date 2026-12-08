# Integrity and history-preservation check — 2026-12-05

Branch `evolve/corrected-science`, compared with `main` (commit `c4c0dcd`).
Changes after the last commit are uncommitted at the time of writing.

## Unchanged (verified with `git diff --quiet main -- <path>`)
- `models/best_model.joblib` — the frozen CardioLens 1.x model.
- `data/` (raw Cleveland CSV, external UCI cohorts) and `notebooks/`.
- Every internal result: `reports/metrics.json`, `cv_results.json`,
  `threshold_*.csv`, `uncertainty_*`, `nested_cv_*`, `subgroup_*`,
  `calibration_report.md`, `decision_curve_report.md`, `feature_importance.csv`
  and their figures. The frozen model reproduces test ROC-AUC 0.8917748917748918
  and Brier 0.13706693690256924 (tests + `docs/audit/experiments`).

## Changed on purpose (approved), with the old version preserved
| What changed | Why | Where the previous version is kept |
|---|---|---|
| `reports/external_*` + `reports/figures/external_*` | encoding correction | `reports/superseded/2026-12_external_encoding_bug/` — byte-identical (EOL-normalised) to `main` |
| `docs/final-dossier/CardioLens_Project_Dossier.pdf` + 3 charts | corrected numbers | `docs/final-dossier/superseded/2026-06_original/` — PDF byte-identical to `main` |
| `reports/model_card.md`, `phase5_completion_report.md`, README, dossier MD | corrected numbers / superseded notes | git history (`main`) |
| `src/schema.py`, `src/external_validation.py`, `src/_shared.py` | correction, UTF-8 | git history |
| `src/predict.py`, `src/patient_report.py` | cached, read-only inference; output byte-identical | git history |
| `tests/test_pipeline.py` | corrected mapping test; obsolete Streamlit test replaced by tests of the shipped app | git history |

## Guard
`python quality/verify_frozen.py` → `PASS: 86 frozen files unchanged`. The
manifest was re-baselined after the approved changes above; before
re-baselining, the guard correctly failed on `tests/test_pipeline.py`.

## CardioLens 2.0 research isolation
`research/cardiolens2/` reads repository files read-only (Study B uses the
corrected schema and UCI data) and writes only to `research/cardiolens2/results/`.
It never imports or loads `models/`. Downloaded NHANES files are listed with
SHA-256 in `research/cardiolens2/data/download_manifest.json`.
