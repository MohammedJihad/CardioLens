# Evolution decisions

The current user request supersedes older phase-stop/commit instructions in the archive. No commit, push or deployment was performed.

1. Preserve all of src/, models/, data/, reports/, notebooks/ and tests/ byte-for-byte. SHA-256 guard: `python quality/verify_frozen.py`.
2. Retain the frozen model. Align deployment scikit-learn with its serialized 1.8.0 metadata. This does not establish the complete original training environment; the audit environment is separately recorded.
3. Correct UI categorical labels using UCI reconciliation, preserving every numeric value in the API contract. Display an evidence caveat on every page. Do not recompute the historical external metrics.
4. Teach threshold tradeoffs from the existing CSV; never optimize on the holdout. Static JSON has a source hash and a regression check.
5. Keep local explanations described accurately as marginal, non-additive and non-causal.

## Required decisions before public release

- Approve a minimal protected-source change to `src/patient_report.py`: call `load_processed(save=False)` wherever inference/report explanation reads it. Then prove inference creates no files. No global monkeypatch or alternate copy of explanation math is acceptable.
- Approve a versioned scientific correction protocol for `src/schema.py` and its mapping test. Create new results in experiments/, leaving historical reports intact. Include all four category mappings and cross-cohort overlap checks.
- Decide how to retire the protected test requiring a removed Streamlit application. Do not add Streamlit or fake the file to make the suite green.
- Verify all production dependency advisories, a real readiness probe, request-size/rate controls, no input logging, and a browser accessibility/performance audit. No deployment has been performed.

## Reproducibility

`docs/evolution/provenance.json` records the UCI source URL, license, hashes, reconciliation method and counts. The audit's source download is not used for training. The standalone audit deliverables include the script and original public source file. Run the reconciliation only in its audit directory layout. Do not merge source cohorts into training without a separate protocol.
