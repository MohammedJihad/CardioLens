# Reproducing CardioLens (1.x frozen model + 2.0 research)

Everything below runs offline except the one-time NHANES download (public CDC
servers). Nothing is deployed and no account or key is needed.

## 0. Environment

| Component | Version used for the published results |
|---|---|
| Python | 3.12 |
| scikit-learn | **1.8.0** (must match `models/best_model.joblib`) |
| pandas / numpy / joblib / matplotlib | current releases at time of run |
| fastapi / uvicorn / httpx / pytest | current releases at time of run |
| research only | xgboost, lightgbm, catboost, scipy |
| dossier patch only | pymupdf |
| Node.js | 20+ (frontend) |

```
python -m venv .venv
.venv\Scripts\activate          # Windows  (source .venv/bin/activate elsewhere)
pip install -r requirements.txt "scikit-learn==1.8.0" xgboost lightgbm catboost pymupdf "uvicorn[standard]"
```

Windows note: set `PYTHONUTF8=1` so every report is written as UTF-8.

## 1. Verify that nothing historical changed

```
python quality/verify_frozen.py
```
Checks SHA-256 (line-ending neutral) of every file under `src/ models/ reports/
data/ notebooks/ tests/` against `quality/frozen-manifest.json`, plus the
threshold evidence snapshot. Superseded results live in
`reports/superseded/2026-12_external_encoding_bug/` and
`docs/final-dossier/superseded/2026-06_original/`.

## 2. CardioLens 1.x (frozen model) — tests and results

```
pytest                                   # full suite
python -m src.external_validation        # regenerates corrected external results
python scripts/export_reports_summary.py # regenerates both website snapshots
python docs/final-dossier/build/update_dossier_2026_12.py   # re-patches the PDF from the archived original
```
Do **not** run `python -m src.train`: it retrains and overwrites the frozen model.

## 3. API: protection, load and concurrency

```
uvicorn api.main:app --reload            # http://127.0.0.1:8000/docs
python quality/load_test.py --out quality/load_test_results.json
```

## 4. Frontend (CardioLens 2.0 website)

```
cd frontend
npm ci
npm run verify        # typecheck + lint + unit/parity tests + production build + built-site tests
npm run dev           # http://localhost:3000
```
`npm run test:e2e` then runs the Playwright browser suite against the production
build, using the installed Google Chrome: 96 tests covering every page, the labs,
the explorer against the engine, the legacy demo with a mocked API, axe WCAG 2.2 AA
in light and dark, and mobile layout. CI runs both.

`npm run verify` includes the browser-engine parity test (403 cases against
scikit-learn), the banned-wording scan of every built page, an internal-link
check and consistency checks between `src/data/v2/` and the research result files.

## 5. CardioLens 2.0 research (independent of the frozen model)

Protocol first: `research/cardiolens2/PROTOCOL.md` (its hash is in `PROTOCOL.sha256`).

```
python research/cardiolens2/data/download.py         # ~127 MB from CDC, SHA-256 manifest
python research/cardiolens2/data/build_cohort.py     # cohort + participant flow
cd research/cardiolens2/experiments
python study_a_nhanes.py                             # NHANES: 6 models x 2 tiers (long run)
python study_b_uci_sites.py                          # UCI four sites, leave-one-site-out
python make_figures.py                               # figures from the saved results
```
Results land in `research/cardiolens2/results/`. Compare
`data/download_manifest.json` hashes to confirm identical inputs.

### 5b. R2 — pre-registered external validation (NHANES III, NHANES 2009–2010)

Protocol: `research/cardiolens2/PROTOCOL_R2.md` (hash in `PROTOCOL_R2.sha256`,
computed on LF-normalised bytes of `PROTOCOL_R2.frozen.md`).

```
cd research/cardiolens2/experiments
python r2_freeze_models.py                 # refit on 1999-2008 with Study A params, hash every model
cd ../data
python download_r2.py                      # NHANES III + 2009-10 + 2019 mortality files, SHA-256 manifest
python build_cohort_r2.py                  # cohorts + flow
cd ../experiments
python r2_evaluate.py                      # refuses to run if protocol or any model hash differs
python r2_figures.py
```

### 5c. Website snapshot

```
python research/cardiolens2/export_site_data.py   # results -> frontend/src/data/v2/*.json (+ parity fixtures)
```
This is the only path from research results to the website. It needs the
processed cohorts (`data/processed/*.csv.gz`, rebuilt by the scripts above) for
the aggregated histograms and percentiles; no record-level data is exported.

## 6. Earlier audit experiments

`docs/audit/experiments/` — encoding-signature check, frozen-model audit,
alternative-model comparison (see the Arabic assessment report).
