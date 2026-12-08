"""Study A — NHANES 10-year CVD death: model families × feature tiers (PROTOCOL.md).

Stage 1  development-only repeated 5x5 CV with inner 3-fold tuning (log loss)
Stage 2  pre-registered selection rule (1-SE + simplicity + calibration gate)
Stage 3  single evaluation of every model on the temporal-validation cycles,
         raw and Platt-recalibrated, with bootstrap CIs, subgroups, reliability
         and decision curves; imbalance arms; complete-case sensitivity.

    python research/cardiolens2/experiments/study_a_nhanes.py [--quick]
--quick uses 1x5 CV and is for smoke-testing the code only (not reportable).
"""
from __future__ import annotations

import argparse
import json
import time
import warnings
from pathlib import Path

import numpy as np
import pandas as pd
from joblib import Parallel, delayed
from sklearn.base import clone
from sklearn.calibration import CalibratedClassifierCV
from sklearn.compose import ColumnTransformer
from sklearn.ensemble import RandomForestClassifier
from sklearn.impute import SimpleImputer
from sklearn.linear_model import LogisticRegression
from sklearn.model_selection import GridSearchCV, RepeatedStratifiedKFold, StratifiedKFold
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import SplineTransformer, StandardScaler

import metrics as M

warnings.filterwarnings("ignore")
HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
RESULTS = ROOT / "results"
SEED = 42

CONT0 = ["age", "sbp", "bmi"]
BIN0 = ["male", "bp_med", "smoker", "diabetes"]
CONT1 = CONT0 + ["total_chol", "hdl", "hba1c"]
TIERS = {"tier0_office": (CONT0, BIN0), "tier1_labs": (CONT1, BIN0)}
SIMPLICITY = ["logreg", "spline_logreg", "catboost", "lightgbm", "xgboost", "random_forest"]


def preprocessor(cont, binary, spline=False):
    cont_steps = [("impute", SimpleImputer(strategy="median", add_indicator=True)),
                  ("scale", StandardScaler())]
    if spline:
        cont_steps = [("impute", SimpleImputer(strategy="median")),
                      ("spline", SplineTransformer(n_knots=4, degree=3, extrapolation="linear")),
                      ("scale", StandardScaler())]
    return ColumnTransformer([
        ("cont", Pipeline(cont_steps), cont),
        ("bin", SimpleImputer(strategy="most_frequent", add_indicator=True), binary),
    ])


def model_specs():
    from catboost import CatBoostClassifier
    from lightgbm import LGBMClassifier
    from xgboost import XGBClassifier
    return {
        "logreg": (LogisticRegression(max_iter=5000), {"clf__C": [0.01, 0.1, 1, 10]}, False),
        "spline_logreg": (LogisticRegression(max_iter=5000), {"clf__C": [0.01, 0.1, 1]}, True),
        "random_forest": (RandomForestClassifier(n_estimators=300, random_state=SEED, n_jobs=1),
                          {"clf__min_samples_leaf": [20, 50, 100], "clf__max_features": ["sqrt", 0.5]}, False),
        "xgboost": (XGBClassifier(subsample=0.8, colsample_bytree=0.8, min_child_weight=5,
                                  eval_metric="logloss", random_state=SEED, n_jobs=1, verbosity=0),
                    {"clf__max_depth": [2, 3], "clf__learning_rate": [0.03, 0.1],
                     "clf__n_estimators": [200, 400]}, False),
        "lightgbm": (LGBMClassifier(min_child_samples=50, subsample=0.8, subsample_freq=1,
                                    colsample_bytree=0.8, random_state=SEED, n_jobs=1, verbose=-1),
                     {"clf__num_leaves": [4, 8], "clf__learning_rate": [0.03, 0.1],
                      "clf__n_estimators": [200, 400]}, False),
        "catboost": (CatBoostClassifier(random_seed=SEED, verbose=0, thread_count=1,
                                        allow_writing_files=False),
                     {"clf__depth": [3, 4], "clf__learning_rate": [0.03, 0.1],
                      "clf__iterations": [300, 600]}, False),
    }


def imbalance_specs():
    from lightgbm import LGBMClassifier
    return {
        "logreg_balanced": (LogisticRegression(max_iter=5000, class_weight="balanced"),
                            {"clf__C": [0.01, 0.1, 1, 10]}, False),
        "lightgbm_balanced": (LGBMClassifier(min_child_samples=50, subsample=0.8, subsample_freq=1,
                                             colsample_bytree=0.8, class_weight="balanced",
                                             random_state=SEED, n_jobs=1, verbose=-1),
                              {"clf__num_leaves": [4, 8], "clf__learning_rate": [0.03, 0.1],
                               "clf__n_estimators": [200, 400]}, False),
    }


def tuned(est, grid, spline, tier):
    cont, binary = TIERS[tier]
    pipe = Pipeline([("prep", preprocessor(cont, binary, spline)), ("clf", clone(est))])
    inner = StratifiedKFold(3, shuffle=True, random_state=SEED)
    return GridSearchCV(pipe, grid, scoring="neg_log_loss", cv=inner, n_jobs=1, refit=True)


def cv_fold(name, spec, tier, X, y, tr, te):
    est, grid, spline = spec
    gs = tuned(est, grid, spline, tier).fit(X.iloc[tr], y[tr])
    p = gs.predict_proba(X.iloc[te])[:, 1]
    return {"model": name, "tier": tier, **M.core(y[te], p)}


def stage1(dev, specs, repeats):
    y = dev["cvd_death_10y"].to_numpy()
    folds = list(RepeatedStratifiedKFold(n_splits=5, n_repeats=repeats, random_state=SEED).split(dev, y))
    jobs = [(name, spec, tier, i, tr, te) for tier in TIERS for name, spec in specs.items()
            for i, (tr, te) in enumerate(folds)]
    rows = Parallel(n_jobs=7, verbose=0)(
        delayed(lambda n, s, t, i, tr, te: {**cv_fold(n, s, t, dev, y, tr, te), "fold": i})(*j)
        for j in jobs)
    return pd.DataFrame(rows)


def select(cv: pd.DataFrame) -> dict:
    """PROTOCOL §5, applied per tier."""
    out = {}
    for tier, g in cv.groupby("tier"):
        agg = g.groupby("model").agg(ll=("log_loss", "mean"), ll_sd=("log_loss", "std"),
                                     n=("log_loss", "size"), auc=("roc_auc", "mean"),
                                     slope=("cal_slope", "mean"), o_e=("o_e", "mean"))
        agg["ll_se"] = agg["ll_sd"] / np.sqrt(agg["n"])
        best = agg["ll"].idxmin()
        within = agg[agg["ll"] <= agg.loc[best, "ll"] + agg.loc[best, "ll_se"]].index.tolist()
        ordered = [m for m in SIMPLICITY if m in within]
        chosen, reason = None, ""
        for m in ordered:
            if 0.8 <= agg.loc[m, "slope"] <= 1.2 and 0.8 <= agg.loc[m, "o_e"] <= 1.25:
                chosen, reason = m, "simplest model within 1 SE of best CV log loss that passes the calibration gate"
                break
        if chosen is None:
            chosen, reason = best, "no model in the 1-SE set passed the gate; best + Platt to be examined"
        out[tier] = {"best_by_log_loss": best, "within_1se": ordered, "selected": chosen,
                     "reason": reason, "table": agg.round(5).reset_index().to_dict(orient="records")}
    return out


def final_eval(dev, val, specs, tag=""):
    """Fit every model on all development data; evaluate ONCE on temporal validation."""
    ytr, yte = dev["cvd_death_10y"].to_numpy(), val["cvd_death_10y"].to_numpy()
    prev_dev = float(ytr.mean())

    def run(name, spec, tier):
        est, grid, spline = spec
        gs = tuned(est, grid, spline, tier).fit(dev, ytr)
        p_raw = gs.predict_proba(val)[:, 1]
        platt = CalibratedClassifierCV(gs.best_estimator_, method="sigmoid",
                                       cv=StratifiedKFold(5, shuffle=True, random_state=SEED)).fit(dev, ytr)
        p_platt = platt.predict_proba(val)[:, 1]
        res = {"model": name, "tier": tier, "best_params": {k: (v if not isinstance(v, np.generic) else v.item())
                                                            for k, v in gs.best_params_.items()}}
        for arm, p in (("raw", p_raw), ("platt", p_platt)):
            m = M.full(yte, p, prevalence_ref=prev_dev)
            m["roc_auc_ci"] = M.bootstrap_ci(yte, p, lambda a, b: M.core(a, b)["roc_auc"], n=1000)
            m["log_loss_ci"] = M.bootstrap_ci(yte, p, lambda a, b: M.core(a, b)["log_loss"], n=1000)
            m["reliability"] = M.reliability_curve(yte, p)
            res[arm] = m
        return res, p_raw, p_platt

    jobs = [(n, s, t) for t in TIERS for n, s in specs.items()]
    outs = Parallel(n_jobs=7)(delayed(run)(*j) for j in jobs)
    preds = {(r["model"], r["tier"]): (pr, pp) for r, pr, pp in outs}
    return [r for r, _, _ in outs], preds


def subgroups(val, preds, model, tier):
    y = val["cvd_death_10y"].to_numpy()
    p = preds[(model, tier)][0]
    groups = {"sex": np.where(val["male"] == 1, "male", "female"),
              "age_band": np.where(val["age"] < 60, "40-59", "60-79"),
              "race_ethnicity": val["race_ethnicity"].fillna("unknown").to_numpy()}
    out = {}
    for gname, labels in groups.items():
        for lab in pd.unique(labels):
            idx = labels == lab
            if y[idx].sum() >= 5 and (y[idx] == 0).sum() >= 5:
                out[f"{gname}={lab}"] = {
                    "n": int(idx.sum()), "events": int(y[idx].sum()),
                    "roc_auc": round(M.core(y[idx], p[idx])["roc_auc"], 3),
                    "roc_auc_ci": [round(v, 3) for v in M.bootstrap_ci(
                        y[idx], p[idx], lambda a, b: M.core(a, b)["roc_auc"], n=500)],
                    "o_e": round(float(y[idx].mean() / p[idx].mean()), 3)}
            else:
                out[f"{gname}={lab}"] = {"n": int(idx.sum()), "events": int(y[idx].sum()),
                                         "note": "fewer than 5 events: not estimated"}
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--quick", action="store_true")
    args = ap.parse_args()
    t0 = time.time()
    data = pd.read_csv(ROOT / "data/processed/nhanes_cvd10.csv.gz")
    dev = data[data["split"] == "development"].reset_index(drop=True)
    val = data[data["split"] == "temporal_validation"].reset_index(drop=True)
    specs = model_specs()
    repeats = 1 if args.quick else 5
    suffix = "_QUICK_NOT_REPORTABLE" if args.quick else ""

    cv = stage1(dev, specs, repeats)
    cv.to_csv(RESULTS / f"study_a_cv_folds{suffix}.csv", index=False)
    selection = select(cv)
    print("stage1+2 done", round(time.time() - t0), "s", {t: s["selected"] for t, s in selection.items()})

    final, preds = final_eval(dev, val, specs)
    imb, imb_preds = final_eval(dev, val, imbalance_specs())

    # Q2: tier comparison for the selected model and for LR, paired bootstrap on validation.
    yv = val["cvd_death_10y"].to_numpy()
    tier_delta = {}
    for model in sorted({selection[t]["selected"] for t in TIERS} | {"logreg"}):
        p0, p1 = preds[(model, "tier0_office")][0], preds[(model, "tier1_labs")][0]
        tier_delta[model] = {
            "delta_auc_tier1_minus_tier0": M.paired_bootstrap_delta(
                yv, p1, p0, lambda a, b: M.core(a, b)["roc_auc"]),
            "delta_log_loss_tier1_minus_tier0": M.paired_bootstrap_delta(
                yv, p1, p0, lambda a, b: M.core(a, b)["log_loss"]),
        }
    # Q1: every model vs LR on the same tier (paired).
    vs_lr = {}
    for (model, tier), (p, _) in preds.items():
        if model != "logreg":
            vs_lr[f"{model}|{tier}"] = {
                "delta_auc_vs_logreg": M.paired_bootstrap_delta(
                    yv, p, preds[("logreg", tier)][0], lambda a, b: M.core(a, b)["roc_auc"]),
                "delta_log_loss_vs_logreg": M.paired_bootstrap_delta(
                    yv, p, preds[("logreg", tier)][0], lambda a, b: M.core(a, b)["log_loss"])}

    sel_tier1 = selection["tier1_labs"]["selected"]
    sub = {f"{sel_tier1}|tier1_labs": subgroups(val, preds, sel_tier1, "tier1_labs")}
    if sel_tier1 != "logreg":
        sub["logreg|tier1_labs"] = subgroups(val, preds, "logreg", "tier1_labs")

    # Complete-case sensitivity for LR (tier 1).
    cc_cols = TIERS["tier1_labs"][0] + TIERS["tier1_labs"][1]
    dev_cc, val_cc = dev.dropna(subset=cc_cols), val.dropna(subset=cc_cols)
    cc, _ = final_eval(dev_cc, val_cc, {"logreg": specs["logreg"]})

    # Interpretable artefact: the LR tier-1 coefficients (for the transparent product model).
    est, grid, spline = specs["logreg"]
    lr = tuned(est, grid, spline, "tier1_labs").fit(dev, dev["cvd_death_10y"])
    names = lr.best_estimator_.named_steps["prep"].get_feature_names_out()
    coefs = dict(zip(names, lr.best_estimator_.named_steps["clf"].coef_[0].round(4).tolist()))
    coefs["intercept"] = round(float(lr.best_estimator_.named_steps["clf"].intercept_[0]), 4)

    out = {"quick_mode": args.quick, "cv_repeats": repeats,
           "n_dev": int(len(dev)), "n_val": int(len(val)),
           "events_dev": int(dev["cvd_death_10y"].sum()), "events_val": int(yv.sum()),
           "selection": selection, "temporal_validation": final, "imbalance_arms": imb,
           "tier_comparison": tier_delta, "vs_logreg": vs_lr, "subgroups": sub,
           "complete_case_logreg_tier1": cc, "logreg_tier1_coefficients_standardised": coefs,
           "runtime_seconds": round(time.time() - t0)}
    (RESULTS / f"study_a_results{suffix}.json").write_text(json.dumps(out, indent=2) + "\n", encoding="utf-8")
    np.savez_compressed(RESULTS / f"study_a_val_predictions{suffix}.npz", y=yv,
                        **{f"{m}__{t}__raw": v[0] for (m, t), v in preds.items()},
                        **{f"{m}__{t}__platt": v[1] for (m, t), v in preds.items()},
                        **{f"{m}__{t}__raw": v[0] for (m, t), v in imb_preds.items()})
    print("done", round(time.time() - t0), "s")


if __name__ == "__main__":
    main()
