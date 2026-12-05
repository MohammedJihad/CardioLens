# CardioLens: independent audit and development decision

Date: 2 November 2026. Scope: the supplied ZIP, not a live deployment. This report was written before implementation changes. Historical artifacts are evidence of past runs, not independently validated clinical findings. Execution results and completed changes are recorded separately in `Verification.md`.

## Decision

Evolve CardioLens into an **educational evidence explorer**: a small, transparent application that teaches why a high ranking score does not establish reliable probabilities or transportability. Do not train a more elaborate model yet. The highest-value work is resolving provenance, making limitations visible, preserving reproducibility, and letting readers explore the evidence already present.

The external-validation pipeline has a substantive categorical-encoding defect. Historical external metrics must remain unchanged, but should not be presented as reliable estimates of transfer until a separately approved scientific revision is performed.

## 1. Current condition and inventory

The repository contains a Next.js 14 App Router frontend, TypeScript, Tailwind, Recharts and React 18; a stateless FastAPI service; a scikit-learn research package; one serialized model; Cleveland raw/processed tables; three external cohorts; an original notebook; research Markdown/JSON/CSV/PNG reports; design documentation; and Docker/Render configuration. There is no database or authentication. No Git history is available in the archive.

Implemented: seven application routes; light/dark theme; responsive navigation; labeled input controls and error states; live prediction with local marginal explanations; external-cohort charts; internal confusion matrix; research report summaries. Research code and artifacts exist for five candidate baselines, isotonic calibration, nested CV, bootstrap intervals, subgroup analysis, permutation importance, SHAP proxy analysis, thresholds, decision curves, learning curves and external validation.

Partial: scientific evidence in the UI. Many values remain in reports but are absent from the frontend snapshot. The threshold page says a full sweep is unavailable to it, although `reports/threshold_metrics.csv` already contains nine points. Probability calibration is reduced to a Brier headline. Transparency content is manually curated rather than generated from the model/data cards. Download buttons and planned endpoints require verification rather than assuming the plan was completed.

Plan only / absent: `/reports-summary` and `/example-inputs` API endpoints, frontend automated tests, a configured lint tool, CI, planned Framer Motion/GSAP experience. These are not all desirable additions: elaborate motion has less value than trustworthy evidence.

## 2. What is already strong

- Preprocessing is inside fitted pipelines: numeric median imputation/scaling and categorical imputation/one-hot encoding operate inside CV folds.
- Model-family selection uses the training partition, with a separate stratified holdout. Threshold selection uses training OOF predictions rather than test labels.
- A dummy model is included; ROC-AUC is accompanied by precision, sensitivity, specificity, F1, PR-related metrics, Brier and log loss.
- Research artifacts already discuss small samples, exploratory subgroups, external missingness, calibration disagreement and non-causal explanations.
- Static pages do not require a running backend. Theme tokens, typography, focus styles, skip link, native labels and reduced-motion treatment provide a coherent base.

These strengths do not erase the provenance and evaluation issues below.

## 3. Critical scientific findings

### A. Source reconciliation reveals incorrect category harmonization

Downloaded the public original UCI archive into an isolated audit folder. Matched all 303 supplied raw rows to unique original-source candidates using eight unchanged fields: age, sex, resting blood pressure, cholesterol, maximum heart rate, oldpeak, exercise angina and fasting blood sugar. Matching did not use the disputed categories or outcome. This is record reconciliation, not new clinical research. The supplied duplicate remains a duplicate; matching 303 rows does not establish 303 independent people.

Observed original → supplied mappings:

| Field | Observed mapping | Current implementation |
|---|---|---|
| cp | 1→3, 2→1, 3→2, 4→0 | subtracts one |
| slope | 1→2, 2→1, 3→0 | subtracts one |
| thal | 3→2, 6→1, 7→3, missing→0 | swaps normal/fixed categories |
| restecg | 0→1, 1→2, 2→0 | no remapping |
| target | original num=0→target=1; num>0→target=0 | target inversion is supported |

See `provenance.json` and the reproducible audit script. Thus the target inversion has stronger support than the original correlation-based rationale, but `src/schema.py` does not align external features to the actual training encodings. The existing mapping test merely asserts the incorrect table. Current frontend category labels inherit these errors. `thal` is a thallium-test code, not a thalassemia result.

Do not edit protected tests, reports, model or datasets. A corrected scientific branch needs an explicit protocol and approval before recalculating or superseding conclusions. Safe current work: make the problem visible and correct display labels from verified provenance while preserving numeric inputs.

### B. Artifact identity differs from the supplied expectation

Observed model MD5: `fabec77a77766dee185e0e2f2d2f61d3`.
User-supplied text: `fabec77a77766dee1850e2f2d2f61d3`.
They are not equal. Preserve the supplied artifact; do not manufacture a matching checksum or claim verified identity against that string. A SHA-256 manifest will identify this exact archive's files.

### C. Threshold discrepancy

At 0.50, report counts TP20/FN8/TN28/FP5 support sensitivity 0.714 and specificity 0.848. At 0.20, `threshold_test_evaluation.csv` and the sweep both contain TP28/FN0/TN20/FP13, supporting sensitivity 1.000 and specificity 0.606, not the 0.000 in the request. Display source evidence and flag the discrepancy; leave historical files untouched.

The 5:1 cost ratio is illustrative. The search starts at 0.20, and selects its boundary; this is not a universal optimum. OOF threshold estimates condition on a family chosen using the same training dataset, so they do not capture all selection uncertainty. Repeated use of the same holdout in exploratory reports also limits future confirmatory claims.

### D. Calibration and evaluation interpretation

The frozen calibrated Random Forest uses isotonic calibration on a very small training set. Existing OOF log loss is substantially worse for isotonic than for the alternatives despite its slightly better Brier. Prefer pre-specified repeated nested comparisons of sigmoid/no calibration/isotonic in a future isolated experiment. Brier measures overall probabilistic accuracy, not calibration alone [2]. External prevalence differs greatly, so raw Brier and average precision comparisons need prevalence baselines.

Nested CV searches LR/RF/SVM without the deployed calibrated ensemble and without MLP. It estimates that search procedure, not the frozen artifact. Fold standard deviations are not confidence intervals. Bootstrap holdout intervals condition on one fitted model and one split; they omit training/model-selection variability. The subgroup report uses the uncalibrated model; overlapping intervals do not prove no difference or fairness. Switzerland's very small negative group makes specificity and ROC uncertainty especially unstable.

The PR metric is `average_precision_score`, which should be explicitly distinguished from trapezoidal area under a precision-recall curve. SHAP describes an uncalibrated proxy; local explanation uses one-feature-at-a-time replacement and is neither SHAP nor additive. Its baseline uses the entire cleaned cohort, including holdout rows: this is explanatory reference contamination, not evidence that the fitted predictor trained on holdout labels. Categorical means in error profiles are not meaningful ordinal summaries.

The target is retrospective disease presence, not future heart-attack risk with a defined prediction horizon. Do not imply prevention advice, treatment utility, or clinical validity. Decision-curve demonstrations require a defensible action, calibrated probability and relevant population before real utility claims [1].

## 4. Engineering and product findings

| Priority | Evidence | Impact / remedy |
|---|---|---|
| Essential | `explain_prediction` calls `load_processed()` with saving enabled | Every live prediction may write protected data; read-only deployment can fail. Requires separately approved source refactor, not monkeypatching. |
| Essential | Serialized estimators report scikit-learn 1.8.0; API requirement is `<1.7` | Deployment excludes the training version. Pin the runtime to verified model version and test loading; do not retrain. |
| Essential | Docker and Render execute `src.data` during build | Regenerates frozen data. Remove regeneration from deployment configuration; use packaged artifact. |
| Essential | Next 14 maintenance/security status | Upgrade to supported patched release after compatibility verification; do not assume every advisory is exploitable here [6]. |
| Essential | Protected test requires absent Streamlit app | Preserve the failing test; record the conflict. Adding a dummy app or weakening the test is unacceptable. |
| High | No frontend test command; `next lint` lacks configured ESLint | Add explicit regression checks outside protected `tests/`. |
| High | Response JSON is cast, not validated | Reject malformed/nonfinite score/factor responses; return a controlled error. |
| High | Editing inputs leaves old results; in-flight results can arrive after edits | Invalidate stale requests/results and explain state clearly. |
| High | Model deserialized repeatedly; many separate probability calls | Refactor immutable inference service later with parity tests; no global monkeypatches. |
| High | `/health` checks file existence only | Add real readiness separately from liveness; handle missing/corrupt model gracefully. |
| High | No deployment body/rate limits; payloads may appear in validation errors | Document gateway limits and logging policy; verify privacy claims at hosting layer. CORS is not access control. |
| Medium | Snapshot types forced with `as unknown as` and multiple copies | Deterministic export plus source hashes and a drift check. |
| Medium | Missingness wording conflates ca and thal | Report per-feature ranges; do not attribute performance loss solely to missingness. |

Baseline TypeScript and production build passed (the latter needed network access for Google Fonts). Initial Python run exposed dependency mismatch and was not considered a valid reproducibility pass; corrected-environment results are in the verification record. No Lighthouse, clinical validation or production security certification is claimed.

## 5. External opportunities and selection

1. **Original UCI Heart Disease** [3]: highest value now for provenance verification. CC BY 4.0; retain DOI, attribution, download hash and exact transformations. Already downloaded for reconciliation only. Do not merge with the recoded Cleveland table: it represents overlapping records.
2. **Statlog Heart** [4]: 270 records with related variables. Possible overlap with Cleveland means it is not automatically independent validation. Require record-level overlap audit, label mapping and license review before use. Do not add now.
3. **PTB-XL** [5]: publicly available ECG waveforms, not the same task or feature space. Its versioned license and patient-level splits must be honored in any future project. Do not download large waveforms or add a CNN to this tabular demo; it would create a separate product and scientific question.
4. Prospective cardiovascular-risk cohorts require a defined time horizon, censoring and event definition. They cannot validate this retrospective disease-presence model simply because both concern cardiovascular health.

Use TRIPOD+AI's 27-item reporting structure as a completeness guide, not a certification [1]. A useful differentiator is a visible chain from source → encoding → experiment → estimate → limitation, with each result labeled historical, exploratory or validated (none currently clinically validated).

## 6. Recommended architecture

Keep the existing Next.js/FastAPI split. Static research pages consume deterministic versioned snapshots generated from read-only reports; include source paths and SHA-256 hashes. A separate evidence layer records corrections/caveats without overwriting history. The live service eventually loads one verified immutable model and a training-reference baseline at startup, validates inputs and returns typed results plus explanation-method metadata. It must not persist user inputs.

Use `quality/` for additive checks, `experiments/<protocol-id>/` for isolated science and `docs/evolution/` for decisions. Experiments record source versions, environment, split IDs, seeds, preprocessing, model configuration, metrics and limitations. Never reuse the historical test set to advertise a new winner. No database, authentication, Streamlit, paid infrastructure or deployment is needed.

## 7. Ranked roadmap, benefits and risks

| Tier / order | Deliverable and acceptance | Benefit | Risk / boundary |
|---|---|---|---|
| Essential 1 | Provenance report, hashes, source comparison and visible caveat | Stops unsupported transfer claims | Must not silently rewrite history |
| Essential 2 | Correct input labels; artifact/runtime compatibility | Restores semantic and operational integrity | Preserve wire values; source refactor requires approval |
| Essential 3 | Read-only inference and test-contract resolution | Safe deployment; honest checks | Requires protected-source/test decision; proposed only |
| High 4 | Interactive threshold explorer using existing nine CSV rows, keyboard accessible and tabular | Teaches errors/tradeoffs with real evidence | No slider optimization on test set; explicitly post hoc |
| High 5 | Snapshot provenance checks and malformed-response/stale-result handling | Reproducibility and user trust | Add integration tests, avoid duplicated math |
| High 6 | Supported frontend runtime and dependency audit | Security maintenance | Migration/build/browser regression gate |
| High 7 | Uncertainty and prevalence-aware calibration panels | Better interpretation of existing results | Do not fabricate missing bin-level data |
| Advanced 8 | Approved harmonization sensitivity study; fixed frozen model, alternate documented encoding | Quantifies encoding error separately from population shift | New outputs only, no retrospective replacement |
| Advanced 9 | Repeated nested calibration comparison and feature-availability stress tests | Separates calibration variance and missingness effects | Small data; no clinical conclusions; pre-register comparisons |
| Advanced 10 | Held-out subgroup uncertainty with paired differences and shift diagnostics | Educational robustness research | Multiplicity and small groups; no fairness certification |
| Optional 11 | Exact deployed-model SHAP with explicit background and fidelity checks | Richer explanation | Correlated features, compute cost; existing marginal explanation may suffice |

Do not introduce deep learning, an LLM medical adviser, medical imaging, automated patient recommendations, dashboards with invented live monitoring, causal counterfactual claims, or animation for its own sake. These add risk and maintenance without fixing the present validity bottleneck.

## 8. Implementation authorization and gates

The current user request overrides the archive's older instructions to stop after every phase or commit changes. No commits or pushes will occur. Initial inspection did not edit extracted baseline files; tests ran in a disposable copy because existing tests invoke write-producing functions. Implementation will be a separate deliverable copy.

Proceed now with presentation/evidence improvements, immutable-file verification, safe UI behavior and compatible configuration changes. Do not change scientific transforms, retrain, modify protected assets or weaken tests. Protected-source changes needed for read-only inference and scientific corrections remain explicit proposals. This is a bounded first implementation release, not a claim that all advanced research opportunities have been completed.

## Sources consulted

[1] [TRIPOD+AI statement and reporting resources](https://www.tripod-statement.org/).
[2] [scikit-learn probability calibration](https://scikit-learn.org/stable/modules/calibration).
[3] [UCI Heart Disease, DOI and CC BY 4.0](https://archive.ics.uci.edu/dataset/45/heart+disease).
[4] [UCI Statlog Heart](https://www.archive.ics.uci.edu/dataset/145/statlog+heart).
[5] [PhysioNet PTB-XL 1.0.3](https://physionet.org/content/ptb-xl/1.0.3/).
[6] [Next.js October 2026 security release](https://nextjs.org/blog/nextjs-security-update-october-14-2026) and [support policy](https://nextjs.org/support-policy).
[7] [scikit-learn model persistence and version compatibility](https://scikit-learn.org/stable/model_persistence.html).
