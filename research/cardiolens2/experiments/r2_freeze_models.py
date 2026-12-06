"""R2 step 1 — fit and freeze the models under test (PROTOCOL_R2.md §2).

Runs BEFORE any validation data exist on disk. Each model is refitted on all
NHANES 1999-2008 participants with the hyperparameters Study A selected on
development data (no tuning here), serialised, and hashed. The development-only
LR fits are frozen too (sensitivity analysis). The LR coefficients plus the
preprocessing constants are exported as JSON (the browser artefact).

    python research/cardiolens2/experiments/r2_freeze_models.py
"""
from __future__ import annotations

import hashlib
import json
from pathlib import Path

import joblib
import pandas as pd
from sklearn.base import clone
from sklearn.pipeline import Pipeline

from study_a_nhanes import ROOT, TIERS, model_specs, preprocessor

OUT = ROOT / "results" / "r2_frozen_models"
STUDY_A = ROOT / "results" / "study_a_results.json"


def build(name, tier, params):
    est, _grid, spline = model_specs()[name]
    cont, binary = TIERS[tier]
    pipe = Pipeline([("prep", preprocessor(cont, binary, spline)), ("clf", clone(est))])
    return pipe.set_params(**params)


def lr_export(pipe, tier):
    """Everything needed to recompute the LR score without sklearn."""
    prep = pipe.named_steps["prep"]
    cont_pipe = prep.named_transformers_["cont"]
    bin_imp = prep.named_transformers_["bin"]
    cont, binary = TIERS[tier]
    clf = pipe.named_steps["clf"]
    return {
        "tier": tier, "continuous": cont, "binary": binary,
        "continuous_impute_median": cont_pipe.named_steps["impute"].statistics_.tolist(),
        "binary_impute_most_frequent": bin_imp.statistics_.tolist(),
        "feature_names_out": prep.get_feature_names_out().tolist(),
        "scaler_mean": cont_pipe.named_steps["scale"].mean_.tolist(),
        "scaler_scale": cont_pipe.named_steps["scale"].scale_.tolist(),
        "coef": clf.coef_[0].tolist(), "intercept": float(clf.intercept_[0]),
    }


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    data = pd.read_csv(ROOT / "data/processed/nhanes_cvd10.csv.gz")
    y_all = data["cvd_death_10y"].to_numpy()
    dev = data[data["split"] == "development"]
    params = {(r["model"], r["tier"]): r["best_params"]
              for r in json.loads(STUDY_A.read_text(encoding="utf-8"))["temporal_validation"]}
    manifest = {"fitted_on": {"all_1999_2008": {"n": int(len(data)), "events": int(y_all.sum())},
                              "development_1999_2004": {"n": int(len(dev)),
                                                        "events": int(dev["cvd_death_10y"].sum())}},
                "models": {}}
    jobs = [(m, t, "all") for (m, t) in params] + [("logreg", t, "devonly") for t in TIERS]
    for name, tier, fit_on in jobs:
        frame = data if fit_on == "all" else dev
        pipe = build(name, tier, params[(name, tier)]).fit(frame, frame["cvd_death_10y"].to_numpy())
        path = OUT / f"{name}__{tier}__{fit_on}.joblib"
        joblib.dump(pipe, path)
        manifest["models"][path.name] = {"model": name, "tier": tier, "fitted_on": fit_on,
                                         "params": params[(name, tier)],
                                         "sha256": hashlib.sha256(path.read_bytes()).hexdigest()}
        if name == "logreg" and fit_on == "all":
            (OUT / f"logreg__{tier}__coefficients.json").write_text(
                json.dumps(lr_export(pipe, tier), indent=2) + "\n", encoding="utf-8")
        print("frozen", path.name)
    (OUT / "MANIFEST.json").write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
