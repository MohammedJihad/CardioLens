# CardioLens implementation and verification

2 November 2026. The audit preceded implementation. Source deliverable: `CardioLens/`; portable source archive: `CardioLens-evolved.zip`. No commit, push, deployment, retraining, database, authentication or Streamlit addition occurred.

## Completed

- New `/evidence` page with source reconciliation, source attribution, historical-result status and explicit scientific caveats.
- Persistent link to the encoding caveat from every page. No historical metrics replaced.
- Corrected cp, slope, resting ECG and thallium display labels using original-source matching; all API numeric encodings and presets preserved.
- Interactive threshold explorer with nine actual report points, sensitivity/specificity/precision/F1, confusion matrix, keyboard control and an accessible table. Explicitly post hoc, not a new selection method.
- Accurate local explanation wording and Brier interpretation; corrected external missingness wording.
- Stale responses/results invalidated after input edits, reset and unmount. Malformed response values rejected before rendering.
- Next.js 14.2.35 → 15.5.28; PostCSS 8.5.23 shared through a package override; compatible transitive advisory fixes. No forced major dependency sweep.
- Python API requirement aligned to serialized scikit-learn 1.8.0. Removed dataset regeneration from Docker/Render build commands. **Request-time write in protected source remains unresolved.**
- Tablet navigation overflow corrected; existing palette, fonts and responsive styling retained.
- Added `quality/verify_frozen.py`, SHA-256 manifest, frontend regression tests and an `npm test` command outside protected tests/.

## Results

| Check | Observed result |
|---|---|
| Original Python suite, corrected isolated environment | **27 passed, 1 failed, 1 skipped** in 9.13 seconds |
| Remaining original failure | `test_streamlit_app_present_with_disclaimer_language`: absent `app/streamlit_app.py`; deliberately not bypassed |
| Existing skipped test | Opt-in subprocess hang guard, disabled by original test design |
| Warning | Starlette warns about its httpx test-client dependency; no new failures attributed to it |
| Frozen model reproduction | ROC-AUC 0.8917748917748918 and Brier 0.13706693690256924 match original report to tolerance 1e-10 |
| Frozen model confusion at .50 | TN28 / FP5 / FN8 / TP20 |
| Frozen model confusion at .20 | TN20 / FP13 / FN0 / TP28; specificity 20/33, supporting report 0.606 |
| Artifact integrity | 80 files in src/, models/, reports/, data/, notebooks/, tests/ unchanged; nine exported threshold rows equal original CSV |
| Frontend TypeScript | Passed |
| Production build after final changes | Passed; all application pages statically generated |
| Added regression tests | 2 passed: malformed wire data and verified category semantics |
| Browser smoke | Eight routes HTTP 200 with one h1 each; no page exceptions |
| Browser responsive | No document overflow at 390, 820 and 1024 pixels; desktop inspected at 1440 |
| Threshold interaction | End key selects .60; all nine table rows present |
| Delayed response race | Mock prediction completed after input edit; stale result did not appear |
| npm audit after fixes | Zero reported known vulnerabilities, 183 dependency entries; not a security guarantee |
| Selected prohibited-claim scan of generated HTML | No matches for diagnosis, disease probability, you have heart disease, you are safe, medical-grade, clinically validated, patient is positive/negative |

Screenshots: `evidence-desktop.png`, `evidence-mobile.png`, `threshold-desktop.png`. Browser checks used local Chrome with a mocked prediction endpoint for the race case; backend API behavior was exercised by the original Python suite in the disposable copy. No tests were run against deliverable inference paths that could rewrite protected data.

The initial restricted-network build failed downloading fonts; the network-enabled build passed. Initial Python checks ran with an incompatible sklearn environment and incomplete package installation, so they are not used as the final baseline. Final checks used sklearn 1.8.0. `audit-environment.txt` records that audit environment, not a claim to recover the entire original training environment.

## Still open — do not describe this as production-ready

1. Protected `src/patient_report.py` writes processed data during inference. Proposed minimal change: explicitly use `load_processed(save=False)` in explanatory reads; then add write-denial integration coverage. Approval required under the archive's source freeze, respected here.
2. Scientific corrections to `src/schema.py` and its protected test need a separate versioned protocol and approval. Historical external AUC/Brier values are preserved but should not support transfer claims. New comparisons must live outside reports/.
3. The protected Streamlit-presence test conflicts with the user's ban on introducing Streamlit. The full suite is honestly red until that contract is explicitly resolved.
4. The supplied checksum text does not equal the attached model's observed MD5. Do not certify artifact identity against it. SHA-256 manifest identifies the supplied files.
5. Comprehensive axe/screen-reader checks, measured Core Web Vitals, load testing, deployment logging review, Python dependency security audit and full lint configuration were not completed. `npm run lint` retains its legacy configuration limitation. Build/typecheck and targeted regressions are the checks actually performed.
6. No new model training, corrected external metrics, deployed-model SHAP, calibration-bin reconstruction or prospective validation was performed. These are research roadmap items, not completed features.

## Run locally

Frontend: enter `CardioLens/frontend`, run `npm ci`, `npm test`, `npm run build`, then `npm start`. Build downloads the original Google Fonts. Configure `NEXT_PUBLIC_API_BASE_URL` before building for a real backend. Static research pages function without the API.

Integrity guard: from `CardioLens`, run `python quality/verify_frozen.py` (standard library only). This checks the initial frozen manifest and the threshold evidence snapshot.

Research provenance: from `provenance-source`, run `python reconcile.py`. It reads the included original UCI file and preserved project raw table and writes only a separate reconciliation JSON. Attribution/license are included there.

Do not run legacy training/report-generation commands on the deliverable copy: they overwrite frozen paths. Do not deploy the live API before the read-only inference gate above is resolved.
