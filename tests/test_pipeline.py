"""Lightweight tests for the core pipeline contract.

Run with:  pytest -q
These guard the things most likely to break silently: the target fix, the
no-leakage preprocessing shape, and the prediction output schema.
"""
from __future__ import annotations

import numpy as np
import pytest

from src import config
from src.data import clean, load_processed
from src.preprocessing import build_preprocessor
import pandas as pd


def _fake_raw() -> pd.DataFrame:
    # Two rows: one clearly diseased-coded (target=0), one healthy (target=1).
    return pd.DataFrame({
        "age": [60, 45], "sex": [1, 0], "cp": [0, 2], "trestbps": [140, 120],
        "chol": [280, 200], "fbs": [0, 0], "restecg": [0, 1], "thalach": [120, 170],
        "exang": [1, 0], "oldpeak": [3.0, 0.0], "slope": [0, 2], "ca": [3, 0],
        "thal": [3, 2], "target": [0, 1],
    })


def test_target_is_flipped_to_disease_positive():
    out = clean(_fake_raw())
    # raw target=0 (diseased) must become heart_disease=1
    assert out.loc[0, config.TARGET] == 1
    assert out.loc[1, config.TARGET] == 0
    assert config.RAW_TARGET not in out.columns


def test_clean_drops_duplicates():
    raw = pd.concat([_fake_raw(), _fake_raw().iloc[[0]]], ignore_index=True)
    out = clean(raw)
    assert len(out) == 2  # the duplicated first row is removed


def test_processed_dataset_loads_and_balances():
    df = load_processed(save=False)
    assert set(config.FEATURES + [config.TARGET]).issubset(df.columns)
    assert df[config.TARGET].nunique() == 2
    assert 100 < len(df) < 1000  # Cleveland is ~300 rows


def test_preprocessor_outputs_finite_numeric_matrix():
    df = load_processed(save=False)
    pre = build_preprocessor()
    X = pre.fit_transform(df[config.FEATURES])
    assert X.shape[0] == len(df)
    assert np.isfinite(X).all()  # imputation + scaling leave no NaNs


def test_uci_num_severity_rule_maps_0to4_correctly():
    """Original UCI num 0-4: 0 -> absent, 1..4 -> present (NOT inverted)."""
    from src.dataset_registry import apply_target_rule
    out = apply_target_rule(pd.Series([0, 1, 2, 3, 4]), "uci_num_severity")
    assert list(out) == [0, 1, 1, 1, 1]


def test_kaggle_inverted_rule_flips_and_rejects_nonbinary():
    """Kaggle inverted binary: 0<->1 flip; must refuse a non-binary label."""
    from src.dataset_registry import apply_target_rule
    out = apply_target_rule(pd.Series([0, 1, 1, 0]), "kaggle_inverted_binary")
    assert list(out) == [1, 0, 0, 1]
    with pytest.raises(ValueError):
        apply_target_rule(pd.Series([0, 1, 2, 3]), "kaggle_inverted_binary")


def test_schema_harmonize_remaps_uci_encodings():
    """UCI-original cp/slope/restecg/thal translate into the canonical encoding.

    Expected values come from record-level reconciliation against the original
    UCI file (docs/evolution/provenance.json), NOT from a "-1 shift" assumption.
    """
    from src.schema import harmonize
    df = pd.DataFrame({"cp": [1, 4], "slope": [1, 3], "restecg": [0, 2], "thal": [3, 7]})
    out = harmonize(df, "uci_original")
    assert list(out["cp"]) == [3, 0]          # typical angina, asymptomatic
    assert list(out["slope"]) == [2, 0]       # upsloping, downsloping
    assert list(out["restecg"]) == [1, 0]     # normal, LV hypertrophy
    assert list(out["thal"]) == [2, 3]        # normal, reversible defect
    # canonical encoding is returned untouched
    assert harmonize(df, "canonical").equals(df)


def test_schema_mapping_matches_reconciled_provenance():
    """Every pair in the reconciliation record must agree with UCI_TO_CANONICAL."""
    import json
    from src.schema import UCI_TO_CANONICAL
    prov = json.loads((config.ROOT / "docs/evolution/provenance.json").read_text())
    for field, pairs in prov["mappings"].items():
        if field == "target":
            continue
        for pair in pairs:
            src_val, dst_val = (s.strip() for s in pair.split("->"))
            if src_val == "?":
                continue  # missing in source -> Kaggle artefact code, not a real category
            assert UCI_TO_CANONICAL[field][int(float(src_val))] == int(dst_val), (field, pair)


def test_canonical_codes_have_expected_clinical_signature():
    """Semantic contract: disease rate per canonical code must match its meaning.

    Asymptomatic chest pain, flat/downsloping ST and reversible thallium defects
    are the classic high-prevalence groups in this cohort; upsloping ST and a
    normal thallium result are the low-prevalence groups. A future recoding
    error flips these inequalities and fails here, even if the mapping table
    itself is internally consistent.
    """
    df = load_processed(save=False)
    rate = lambda f, v: df.loc[df[f] == v, config.TARGET].mean()  # noqa: E731
    assert rate("cp", 0) > 0.6 > rate("cp", 1)          # asymptomatic >> atypical
    assert rate("slope", 1) > 0.5 > rate("slope", 2)    # flat >> upsloping
    assert rate("thal", 3) > 0.6 > rate("thal", 2)      # reversible >> normal
    assert (df["restecg"] == 2).sum() < 10              # ST-T abnormality is the rare class


def test_predict_one_schema():
    pytest.importorskip("joblib")
    from src.predict import predict_one, public_view, EXAMPLE
    if not config.MODEL_PATH.exists():
        pytest.skip("model not trained yet; run `python -m src.train`")
    out = predict_one(EXAMPLE)
    # preferred public schema
    assert 0.0 <= out["model_score"] <= 1.0
    assert "model score" in out["score_band"].lower()
    assert out["prediction_at_default_threshold"] in (0, 1)
    assert "disclaimer" in out
    # public_view exposes only safe keys (deprecated aliases hidden)
    pub = public_view(out)
    assert "disease_probability" not in pub and "risk_band" not in pub


# --------------------------------------------------------------------------- #
# Phase 1 — evaluation depth                                                  #
# --------------------------------------------------------------------------- #
def test_threshold_table_schema():
    """threshold_table returns one row per grid threshold with all metric columns."""
    from src.thresholds import threshold_table
    y = pd.Series([0, 1, 0, 1, 1, 0, 1, 0])
    proba = np.array([0.1, 0.9, 0.3, 0.6, 0.8, 0.4, 0.55, 0.2])
    tbl = threshold_table(y, proba)
    assert len(tbl) == len(config.THRESHOLD_GRID)
    for col in ["threshold", "TP", "FP", "TN", "FN", "sensitivity_recall",
                "specificity", "precision", "f1", "accuracy",
                "balanced_accuracy", "cost"]:
        assert col in tbl.columns


def test_bootstrap_schema():
    """bootstrap returns point + 95% CI bounds for every metric."""
    from src.uncertainty import bootstrap
    rng = np.random.default_rng(0)
    y = rng.integers(0, 2, size=40)
    proba = rng.random(40)
    res = bootstrap(y, proba, n=50, seed=1)
    assert {"roc_auc", "recall_sensitivity", "brier_score"}.issubset(res)
    for v in res.values():
        assert set(v).issuperset({"point", "ci_low", "ci_high", "n_valid"})


def test_calibration_report_present_and_nonempty():
    """If generated, the calibration report exists and is substantive."""
    p = config.REPORTS_DIR / "calibration_report.md"
    if not p.exists():
        pytest.skip("run `python -m src.calibration_report` first")
    assert len(p.read_text().strip()) > 200


def test_no_generated_report_is_empty():
    """Every generated markdown report under reports/ must be non-empty."""
    md_files = list(config.REPORTS_DIR.glob("*.md"))
    if not md_files:
        pytest.skip("no reports generated yet")
    for f in md_files:
        assert len(f.read_text().strip()) > 50, f"empty report: {f.name}"


# --------------------------------------------------------------------------- #
# Phase 2 — explainability                                                    #
# --------------------------------------------------------------------------- #
def test_explain_prediction_schema():
    """Local explanation returns the documented schema with safe language."""
    if not config.MODEL_PATH.exists():
        pytest.skip("model not trained yet; run `python -m src.train`")
    from src.patient_report import explain_prediction
    from src.predict import EXAMPLE
    out = explain_prediction(EXAMPLE)
    assert set(out) >= {"model_score", "threshold", "score_band",
                        "top_positive_factors", "top_negative_factors", "disclaimer"}
    assert 0.0 <= out["model_score"] <= 1.0
    assert "model score" in out["score_band"].lower()
    assert "not a diagnosis" in out["disclaimer"].lower()
    for factor in out["top_positive_factors"] + out["top_negative_factors"]:
        assert {"feature", "contribution"}.issubset(factor)


def test_patient_report_present_and_safe():
    """If generated, the patient report uses model-score language, no diagnosis claims."""
    p = config.REPORTS_DIR / "sample_patient_report.md"
    if not p.exists():
        pytest.skip("run `python -m src.patient_report` first")
    text = p.read_text().lower()
    assert len(text.strip()) > 200
    assert "model score" in text
    for forbidden in ["you have heart disease", "diagnosed with heart disease",
                      "the patient has heart disease"]:
        assert forbidden not in text


def test_explainability_report_present_and_nonempty():
    p = config.REPORTS_DIR / "explainability_report.md"
    if not p.exists():
        pytest.skip("run `python -m src.explain` first")
    text = p.read_text()
    assert len(text.strip()) > 200
    assert "not causal" in text.lower()  # explanations must disclaim causality


# --------------------------------------------------------------------------- #
# Phase 3 — responsible AI & documentation                                    #
# --------------------------------------------------------------------------- #
def test_subgroup_row_schema():
    """subgroup_row returns counts, rates, and CI-bearing metrics."""
    from src.subgroup import subgroup_row
    rng = np.random.default_rng(0)
    y = rng.integers(0, 2, size=60)
    proba = rng.random(60)
    row = subgroup_row("test", y, proba, n_boot=50)
    assert {"subgroup", "n", "disease_rate", "roc_auc", "roc_auc_ci",
            "recall", "specificity"}.issubset(row)
    assert row["n"] == 60


def test_data_card_and_checklist_present():
    """Phase 3 documentation files exist and are substantive."""
    for name in ("data_card.md", "clinical_reporting_checklist.md"):
        p = config.REPORTS_DIR / name
        if not p.exists():
            pytest.skip(f"{name} not generated yet")
        assert len(p.read_text().strip()) > 200


def test_subgroup_report_is_labelled_exploratory():
    p = config.REPORTS_DIR / "subgroup_report.md"
    if not p.exists():
        pytest.skip("run `python -m src.subgroup` first")
    assert "exploratory" in p.read_text().lower()


def test_subgroup_module_exits_cleanly_as_subprocess(tmp_path):
    """`python -m src.subgroup` must TERMINATE (guards against hanging worker
    pools) and write its outputs.

    OPT-IN: spawning a subprocess and waiting on it under pytest behaves
    differently across environments (CI runners, sandboxes), so this guard is
    **skipped by default** to keep `pytest` deterministic everywhere. Enable it
    with ``RUN_SUBPROCESS_GUARD=1 pytest``. The underlying command is fast and
    exits cleanly when run directly (`python -m src.subgroup` / `make subgroup`).

    Implementation notes (why not a plain ``subprocess.run(capture_output=True)``):
    capturing via PIPE makes the parent block in ``communicate()`` until EOF on the
    pipe. If any short-lived grandchild (BLAS/OpenMP helper, multiprocessing
    resource tracker) inherits the pipe fd and lingers, the parent hangs even
    though the child already exited. So we send stdout to DEVNULL (nothing to wait
    on), poll the child manually, and force-kill the whole process group on
    timeout.
    """
    import os
    import signal
    import subprocess
    import sys
    import time

    if os.environ.get("RUN_SUBPROCESS_GUARD") != "1":
        pytest.skip("opt-in: set RUN_SUBPROCESS_GUARD=1 to run the subprocess hang-guard")
    if not config.MODEL_PATH.exists():
        pytest.skip("model not trained yet; run `python -m src.train`")

    env = dict(os.environ)
    env.update({
        "PYTHONUNBUFFERED": "1",
        "OMP_NUM_THREADS": "1", "OPENBLAS_NUM_THREADS": "1", "MKL_NUM_THREADS": "1",
        "VECLIB_MAXIMUM_THREADS": "1", "NUMEXPR_NUM_THREADS": "1",
    })
    err_log = tmp_path / "subgroup_stderr.log"
    timeout_s = 90

    with open(err_log, "wb") as err:
        proc = subprocess.Popen(
            [sys.executable, "-m", "src.subgroup"],
            cwd=str(config.ROOT),
            stdout=subprocess.DEVNULL,   # no stdout pipe -> no communicate() deadlock
            stderr=err,                  # stderr to a file (also no pipe to block on)
            env=env,
            start_new_session=True,      # own process group, so we can kill the tree
        )
        deadline = time.time() + timeout_s
        while proc.poll() is None and time.time() < deadline:
            time.sleep(0.5)
        if proc.poll() is None:          # still running -> hang: kill the group
            try:
                os.killpg(os.getpgid(proc.pid), signal.SIGKILL)
            except (ProcessLookupError, PermissionError):
                proc.kill()
            try:
                proc.wait(timeout=10)
            except subprocess.TimeoutExpired:
                pass
            pytest.fail(f"`python -m src.subgroup` did not terminate within {timeout_s}s (hang).")

    assert proc.returncode == 0, err_log.read_text()[-2000:]
    assert (config.REPORTS_DIR / "subgroup_report.md").exists()
    assert (config.REPORTS_DIR / "subgroup_metrics.csv").exists()


# --------------------------------------------------------------------------- #
# Phase 4 — product surface (API + app)                                       #
# --------------------------------------------------------------------------- #
def _api_client():
    fastapi = pytest.importorskip("fastapi")  # noqa: F841
    pytest.importorskip("httpx")
    from fastapi.testclient import TestClient
    from api.main import app
    from api.protection import LIMITER
    LIMITER.reset()          # each test starts with a fresh rate-limit window
    return TestClient(app)


def test_api_health():
    client = _api_client()
    r = client.get("/health")
    assert r.status_code == 200
    assert r.json()["status"] == "ok"


def test_api_predict_schema_and_no_diagnosis():
    if not config.MODEL_PATH.exists():
        pytest.skip("model not trained yet; run `python -m src.train`")
    client = _api_client()
    from src.predict import EXAMPLE
    r = client.post("/predict", json=EXAMPLE)
    assert r.status_code == 200
    body = r.json()
    assert {"model_score", "score_band", "default_threshold",
            "above_default_threshold", "disclaimer"}.issubset(body)
    assert 0.0 <= body["model_score"] <= 1.0
    assert "model score" in body["score_band"].lower()
    # no diagnosis-as-output wording anywhere in the response
    blob = " ".join(str(v) for v in body.values()).lower()
    for forbidden in ["diagnosis:", "you have heart disease", "diagnosed with"]:
        assert forbidden not in blob


def test_api_predict_validation_rejects_bad_input():
    client = _api_client()
    from src.predict import EXAMPLE
    bad = {**EXAMPLE, "sex": 5}  # out of range
    assert client.post("/predict", json=bad).status_code == 422


# The original Streamlit demo was removed when the Next.js site replaced it, so
# the old "streamlit app present" test no longer described anything real. These
# tests cover the application that actually ships: the FastAPI service and the
# Next.js snapshot it is paired with.

def test_api_ready_and_model_info_describe_frozen_model():
    client = _api_client()
    assert client.get("/ready").json() == {"status": "ready"}
    info = client.get("/model-info").json()
    assert info["model"] == "Random Forest"
    assert info["features"] == config.FEATURES
    assert "not a diagnosis" in info["disclaimer"].lower()


def test_api_score_equals_predict_one_score():
    """/predict reuses the explanation's row-0 score; it must equal predict_one exactly."""
    from src.predict import EXAMPLE, predict_one
    client = _api_client()
    for rec in (EXAMPLE, {**EXAMPLE, "cp": 2, "oldpeak": 1.0, "ca": 0, "thal": 2}):
        body = client.post("/predict", json=rec).json()
        ref = predict_one(rec)
        assert body["model_score"] == ref["model_score"]
        assert body["score_band"] == ref["score_band"]


def test_api_explanation_factors_are_well_formed():
    from src.predict import EXAMPLE
    body = _api_client().post("/predict", json={**EXAMPLE, "cp": 2, "oldpeak": 1.0}).json()
    assert 0.0 <= body["model_score"] <= 1.0
    for key, direction in (("top_positive_factors", "up"), ("top_negative_factors", "down")):
        for f in body[key]:
            assert f["direction"] == direction
            assert 0.0 <= f["magnitude"] <= 1.0
            assert f["feature"] in config.FEATURE_LABELS.values()


def test_api_rejects_unknown_fields_and_does_not_echo_inputs():
    from src.predict import EXAMPLE
    client = _api_client()
    r = client.post("/predict", json={**EXAMPLE, "name": "Jane Doe"})
    assert r.status_code == 422
    assert "Jane Doe" not in r.text          # submitted values are never reflected back
    r = client.post("/predict", json={**EXAMPLE, "age": 999})
    assert r.status_code == 422 and "999" not in r.text


def test_api_rate_limits_predict_per_client():
    from api.protection import RATE_LIMIT_PER_MINUTE
    from src.predict import EXAMPLE
    client = _api_client()
    codes = [client.post("/predict", json=EXAMPLE).status_code
             for _ in range(RATE_LIMIT_PER_MINUTE + 1)]
    assert codes[:-1] == [200] * RATE_LIMIT_PER_MINUTE
    assert codes[-1] == 429
    limited = client.post("/predict", json=EXAMPLE)
    assert int(limited.headers["retry-after"]) >= 1
    assert client.get("/health").status_code == 200   # other routes stay available


def test_api_rejects_oversized_body_and_sets_security_headers():
    from api.protection import MAX_BODY_BYTES
    client = _api_client()
    big = '{"age": 50, "pad": "' + "x" * (MAX_BODY_BYTES + 10) + '"}'
    r = client.post("/predict", content=big, headers={"content-type": "application/json"})
    assert r.status_code == 413
    h = client.get("/health").headers
    assert h["x-content-type-options"] == "nosniff"
    assert h["cache-control"] == "no-store"


def test_api_cors_allows_only_configured_origin():
    from api.main import FRONTEND_ORIGIN
    client = _api_client()
    pre = {"Access-Control-Request-Method": "POST"}
    ok = client.options("/predict", headers={"Origin": FRONTEND_ORIGIN, **pre})
    assert ok.headers.get("access-control-allow-origin") == FRONTEND_ORIGIN
    bad = client.options("/predict", headers={"Origin": "https://evil.example", **pre})
    assert "access-control-allow-origin" not in bad.headers


def test_rate_limiter_window_and_bounded_memory():
    from api.protection import SlidingWindowLimiter
    now = [0.0]
    lim = SlidingWindowLimiter(limit=2, window=60, max_keys=3, clock=lambda: now[0])
    assert lim.check("a") == 0 and lim.check("a") == 0 and lim.check("a") > 0
    now[0] = 61.0
    assert lim.check("a") == 0                       # window slid
    for k in "bcdef":
        lim.check(k)
    assert len(lim._hits) == 3                        # table never exceeds max_keys


def test_site_snapshot_matches_current_reports():
    """The website shows exactly the external numbers in reports/ (no drift)."""
    import csv
    import json
    snap = json.loads((config.ROOT / "web-data/reports-summary.json").read_text(encoding="utf-8"))
    front = json.loads((config.ROOT / "frontend/src/data/reports-summary.json").read_text(encoding="utf-8"))
    assert snap == front
    key = {"Hungarian": "hungarian", "VA Long Beach": "va", "Switzerland": "switzerland"}
    with open(config.REPORTS_DIR / "external_validation_metrics.csv", encoding="utf-8") as fh:
        for row in csv.DictReader(fh):
            cohort = snap["external"][key[row["cohort"]]]
            assert cohort["roc_auc"] == round(float(row["roc_auc"]), 3)
            assert cohort["brier"] == round(float(row["brier"]), 3)


def test_try_form_labels_match_schema_meanings():
    """Every coded option shown on /try says what the model's code actually means."""
    import re
    from src.schema import CANONICAL_MEANING
    ts = (config.ROOT / "frontend/src/components/try/field-config.ts").read_text(encoding="utf-8")
    for field, meanings in CANONICAL_MEANING.items():
        block = ts[ts.index(f'name: "{field}"'):]
        block = block[:block.index("],")]
        shown = dict((int(v), lab.strip()) for v, lab in
                     re.findall(r'value: (\d+), label: "\d+ — ([^"]+)"', block))
        assert shown == meanings, field


# --------------------------------------------------------------------------- #
# Phase 5 — external validation                                               #
# --------------------------------------------------------------------------- #
def test_external_cohorts_load_and_have_both_classes():
    """Each external cohort loads, harmonises, and has both outcome classes."""
    ed = pytest.importorskip("src.external_data")
    for name in ed.SOURCES:
        path = ed.EXTERNAL_DIR / ed.SOURCES[name][0]
        if not path.exists():
            pytest.skip(f"{name} cohort not cached and no network")
        X, y, _ = ed.load_cohort(name)
        assert len(X) == len(y) > 50
        assert set(y.unique()).issubset({0, 1})
        assert list(X.columns) == config.FEATURES


def test_external_validation_report_is_honest():
    """The report must state the drop and the missing-feature cause, no diagnosis."""
    p = config.REPORTS_DIR / "external_validation_report.md"
    if not p.exists():
        pytest.skip("run `python -m src.external_validation` first")
    text = p.read_text().lower()
    assert "external" in text
    assert "recalibration" in text or "retrain" in text
    assert "missing" in text
    assert "diagnosis" not in text or "not a diagnosis" in text


def test_external_metrics_csv_schema():
    p = config.REPORTS_DIR / "external_validation_metrics.csv"
    if not p.exists():
        pytest.skip("run `python -m src.external_validation` first")
    import csv
    with open(p) as f:
        rows = list(csv.DictReader(f))
    assert len(rows) >= 3
    for r in rows:
        assert {"cohort", "n", "roc_auc", "brier"}.issubset(r)


# --------------------------------------------------------------------------- #
# Phase 5 cleanup — split loader, feature-availability report, doc consistency #
# --------------------------------------------------------------------------- #
def test_external_data_load_cohort():
    """src.external_data.load_cohort returns aligned X/y with both classes."""
    ed = pytest.importorskip("src.external_data")
    name = next(iter(ed.SOURCES))
    if not (ed.EXTERNAL_DIR / ed.SOURCES[name][0]).exists():
        pytest.skip("external cohort not cached and no network")
    X, y, raw = ed.load_cohort(name)
    assert len(X) == len(y) == len(raw) > 50
    assert list(X.columns) == config.FEATURES
    assert set(y.unique()).issubset({0, 1})


def test_external_feature_availability_report_present():
    p = config.REPORTS_DIR / "external_feature_availability.md"
    if not p.exists():
        pytest.skip("run `python -m src.external_validation` first")
    text = p.read_text()
    assert len(text.strip()) > 300
    assert "ca" in text and "thal" in text
    assert "not a clinical validation" in text.lower() or "educational" in text.lower()


def test_docs_have_no_stale_no_external_validation_claim():
    """README and model card must not still claim 'no external validation'."""
    for rel in ("README.md", "reports/model_card.md"):
        p = config.ROOT / rel
        if not p.exists():
            continue
        assert "no external validation" not in p.read_text().lower()


def test_inference_path_never_writes_to_disk(monkeypatch):
    """The live /predict path (score + explanation) must be read-only."""
    import src.patient_report as pr
    from src.predict import EXAMPLE, predict_one
    pr._baseline.cache_clear()

    def _refuse(*_a, **_k):
        raise AssertionError("inference attempted to write a file")

    monkeypatch.setattr(pd.DataFrame, "to_csv", _refuse)
    assert 0.0 <= predict_one(EXAMPLE)["model_score"] <= 1.0
    out = pr.explain_prediction(EXAMPLE)
    assert 0.0 <= out["model_score"] <= 1.0
