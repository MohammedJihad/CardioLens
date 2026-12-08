"""R2 step 2 — evaluate the frozen models ONCE on the external cohorts
(PROTOCOL_R2.md §4) and apply the adoption gates (§5).

Refuses to run if the protocol text or any frozen model differs from its hash.

    python research/cardiolens2/experiments/r2_evaluate.py
"""
from __future__ import annotations

import hashlib
import json
import time
import warnings
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
from sklearn.metrics import roc_auc_score
from sklearn.model_selection import StratifiedKFold

import metrics as M

warnings.filterwarnings("ignore")
ROOT = Path(__file__).resolve().parents[1]
FROZEN = ROOT / "results" / "r2_frozen_models"
RESULTS = ROOT / "results"
SEED = 42
PRIMARY = "logreg__tier0_office__all.joblib"
COHORTS = {"nhanes3": ("nhanes3_cvd10.csv.gz", "primary: NHANES III 1988-1994, 120 months"),
           "nhanes_2009_2010": ("nhanes0910_cvd9.csv.gz", "secondary: NHANES 2009-2010, 108 months")}


def verify_hashes():
    frozen_text = (ROOT / "PROTOCOL_R2.frozen.md").read_bytes().replace(b"\r\n", b"\n")
    want = (ROOT / "PROTOCOL_R2.sha256").read_text(encoding="utf-8").split()[0]
    assert hashlib.sha256(frozen_text).hexdigest() == want, "PROTOCOL_R2.frozen.md hash mismatch"
    live = (ROOT / "PROTOCOL_R2.md").read_bytes().replace(b"\r\n", b"\n")
    assert live.startswith(frozen_text), "PROTOCOL_R2.md edited above the Deviations section"
    manifest = json.loads((FROZEN / "MANIFEST.json").read_text(encoding="utf-8"))
    for name, info in manifest["models"].items():
        assert hashlib.sha256((FROZEN / name).read_bytes()).hexdigest() == info["sha256"], name
    return manifest


def ci(y, p, fn, n=1000):
    return M.bootstrap_ci(y, p, fn, n=n, seed=SEED)


def evaluate(y, p, prevalence_ref):
    m = M.full(y, p, prevalence_ref=prevalence_ref)
    m["roc_auc_ci"] = ci(y, p, lambda a, b: M.core(a, b)["roc_auc"])
    m["log_loss_ci"] = ci(y, p, lambda a, b: M.core(a, b)["log_loss"])
    m["cal_slope_ci"] = ci(y, p, lambda a, b: M.calibration_slope(a, b))
    m["o_e_ci"] = ci(y, p, lambda a, b: float(a.mean() / b.mean()))
    m["reliability"] = M.reliability_curve(y, p)
    return m


def recal_in_the_large(y, p):
    """Cross-fitted intercept-only update (2 halves, stratified, seed 42)."""
    logit = np.log(np.clip(p, M.EPS, 1 - M.EPS) / (1 - np.clip(p, M.EPS, 1 - M.EPS)))
    out = np.empty_like(p)
    shifts = []
    for fit_idx, apply_idx in StratifiedKFold(2, shuffle=True, random_state=SEED).split(p, y):
        a = M.calibration_intercept(y[fit_idx], p[fit_idx])
        shifts.append(a)
        out[apply_idx] = 1 / (1 + np.exp(-(logit[apply_idx] + a)))
    full_shift = M.calibration_intercept(y, p)
    return out, {"half_sample_shifts": shifts, "full_sample_shift_logit": full_shift,
                 "era_drift_odds_ratio": float(np.exp(full_shift))}


def subgroups(df, y, p_raw, p_recal):
    groups = {"sex": np.where(df["male"] == 1, "male", "female"),
              "age_band": np.where(df["age"] < 60, "40-59", "60-79"),
              "race_ethnicity": df["race_ethnicity"].fillna("unknown").to_numpy()}
    out = {}
    for gname, labels in groups.items():
        for lab in sorted(pd.unique(labels)):
            idx = labels == lab
            ev = int(y[idx].sum())
            row = {"n": int(idx.sum()), "events": ev}
            if ev >= 5 and (y[idx] == 0).sum() >= 5:
                row.update({
                    "roc_auc": float(roc_auc_score(y[idx], p_raw[idx])),
                    "roc_auc_ci": ci(y[idx], p_raw[idx], lambda a, b: M.core(a, b)["roc_auc"], n=500),
                    "o_e_raw": float(y[idx].mean() / p_raw[idx].mean()),
                    "o_e_recalibrated": float(y[idx].mean() / p_recal[idx].mean())})
            else:
                row["note"] = "fewer than 5 events: not estimated"
            out[f"{gname}={lab}"] = row
    return out


def weighted(y, p, w):
    keep = np.isfinite(w) & (w > 0)
    y, p, w = y[keep], p[keep], w[keep]
    return {"n_with_weight": int(keep.sum()),
            "weighted_roc_auc": float(roc_auc_score(y, p, sample_weight=w)),
            "weighted_observed_rate": float(np.average(y, weights=w)),
            "weighted_mean_pred": float(np.average(p, weights=w)),
            "weighted_o_e": float(np.average(y, weights=w) / np.average(p, weights=w))}


def gates(primary, recal, subs):
    lo = primary["roc_auc_ci"][0]
    g1 = lo >= 0.70
    slope_raw = primary["cal_slope"]
    slope_recal = recal["metrics"]["cal_slope"]
    oe_ok = 0.80 <= primary["o_e"] <= 1.25
    g2a = oe_ok and 0.80 <= slope_raw <= 1.20
    slope_ok = 0.80 <= slope_raw <= 1.20
    g2b = (not oe_ok) and slope_ok and 0.80 <= slope_recal <= 1.20   # fails on O/E only
    flagged = {k: round(v["o_e_recalibrated"], 3) for k, v in subs.items()
               if v["events"] >= 20 and "o_e_recalibrated" in v
               and not 0.67 <= v["o_e_recalibrated"] <= 1.50}
    if not g1 or not slope_ok:
        verdict = "NOT ADOPTED (G1 or calibration slope fails)"
    elif g2a:
        verdict = "ADOPTED for P1 (G1 + G2a)"
    elif g2b:
        verdict = ("ADOPTED for ranking/relative risk (G1 + G2b); absolute risk only labelled "
                   "as anchored to US 1999-2008 research data, with era drift shown")
    else:
        verdict = "NOT ADOPTED (calibration gate)"
    return {"G1_auc_ci_lower": {"value": lo, "pass": g1},
            "G2a_raw": {"o_e": primary["o_e"], "slope": slope_raw, "pass": g2a},
            "G2b_after_era_recalibration": {"slope_crossfitted": slope_recal, "pass": g2b},
            "G3_fairness": {"groups_outside_0_67_1_5_with_20plus_events": flagged,
                            "requires_visible_warning": bool(flagged)},
            "verdict": verdict}


def main():
    t0 = time.time()
    manifest = verify_hashes()
    models = {name: joblib.load(FROZEN / name) for name in manifest["models"]}
    dev_prev = (manifest["fitted_on"]["all_1999_2008"]["events"]
                / manifest["fitted_on"]["all_1999_2008"]["n"])
    out = {"protocol": "PROTOCOL_R2.md", "primary_model": PRIMARY, "cohorts": {}}
    preds_all = {}
    for key, (fname, label) in COHORTS.items():
        df = pd.read_csv(ROOT / "data" / "processed" / fname)
        y = df["cvd_death"].to_numpy()
        preds = {name: m.predict_proba(df)[:, 1] for name, m in models.items()}
        preds_all[key] = (y, preds)
        res = {"label": label, "n": int(len(y)), "events": int(y.sum()),
               "observed_rate": float(y.mean()),
               "models": {name: evaluate(y, p, dev_prev) for name, p in preds.items()}}
        deltas = {}
        for name, p in preds.items():
            mdl, tier, fit = name.replace(".joblib", "").split("__")
            ref = f"logreg__{tier}__all.joblib"
            if name != ref and fit == "all":
                deltas[name] = {
                    "delta_auc_vs_logreg": M.paired_bootstrap_delta(
                        y, p, preds[ref], lambda a, b: M.core(a, b)["roc_auc"]),
                    "delta_log_loss_vs_logreg": M.paired_bootstrap_delta(
                        y, p, preds[ref], lambda a, b: M.core(a, b)["log_loss"])}
        res["paired_vs_logreg"] = deltas
        p0, p1 = preds["logreg__tier0_office__all.joblib"], preds["logreg__tier1_labs__all.joblib"]
        res["logreg_tier1_minus_tier0"] = {
            "delta_auc": M.paired_bootstrap_delta(y, p1, p0, lambda a, b: M.core(a, b)["roc_auc"]),
            "delta_log_loss": M.paired_bootstrap_delta(y, p1, p0, lambda a, b: M.core(a, b)["log_loss"])}

        if key == "nhanes3":
            recal = {}
            for name in (PRIMARY, "logreg__tier1_labs__all.joblib"):
                p_rc, info = recal_in_the_large(y, preds[name])
                recal[name] = {**info, "metrics": evaluate(y, p_rc, dev_prev), "p": p_rc}
            res["recalibration_in_the_large"] = {k: {kk: vv for kk, vv in v.items() if kk != "p"}
                                                 for k, v in recal.items()}
            subs = subgroups(df, y, preds[PRIMARY], recal[PRIMARY]["p"])
            res["subgroups_primary"] = subs
            res["survey_weighted_primary"] = weighted(y, preds[PRIMARY], df["survey_weight"].to_numpy())
            cc_cols = ["age", "sbp", "bmi", "male", "bp_med", "smoker", "diabetes"]
            cc = df.dropna(subset=cc_cols)
            res["complete_case_primary"] = evaluate(cc["cvd_death"].to_numpy(),
                                                    models[PRIMARY].predict_proba(cc)[:, 1], dev_prev)
            res["gates"] = gates(res["models"][PRIMARY], res["recalibration_in_the_large"][PRIMARY], subs)
            np.savez_compressed(RESULTS / "r2_nhanes3_predictions.npz", y=y,
                                **{n.replace(".joblib", ""): p for n, p in preds.items()},
                                primary_recal=recal[PRIMARY]["p"])
        else:
            pm = res["models"][PRIMARY]
            res["supporting_check"] = {
                "auc_ci_lower_ge_0_70": pm["roc_auc_ci"][0] >= 0.70,
                "slope_in_0_8_1_2": 0.80 <= pm["cal_slope"] <= 1.20,
                "note": "10-year model vs 9-year outcome: O/E < 1 expected by construction"}
        out["cohorts"][key] = res
    out["runtime_seconds"] = round(time.time() - t0)
    (RESULTS / "r2_results.json").write_text(json.dumps(out, indent=2) + "\n", encoding="utf-8")
    g = out["cohorts"]["nhanes3"]["gates"]
    print(json.dumps(g, indent=2))


if __name__ == "__main__":
    main()
