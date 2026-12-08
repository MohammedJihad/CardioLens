"""Study B — UCI four sites (n=920): feature-availability ladder × model family,
leave-one-site-out (PROTOCOL.md §2, Study B).

Feature tiers, ordered by WHEN the information exists in a real work-up:
  pretest_7     age, sex, chest-pain type, resting BP, cholesterol, fasting
                blood sugar, resting ECG            (first visit)
  exercise_11   + max heart rate, exercise angina, ST depression, ST slope
                                                    (after an exercise ECG)
  full_13       + ca (fluoroscopy vessel count), thal (thallium imaging)
                                                    (after advanced testing)

Reads the repository's data files read-only and uses the corrected category
mapping from src/schema.py. Writes only to research/cardiolens2/results/.

    python research/cardiolens2/experiments/study_b_uci_sites.py
"""
from __future__ import annotations

import json
import sys
import warnings
from pathlib import Path

import numpy as np
import pandas as pd
from joblib import Parallel, delayed
from sklearn.compose import ColumnTransformer
from sklearn.impute import SimpleImputer
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder, StandardScaler

import metrics as M
from study_a_nhanes import SEED, model_specs

warnings.filterwarnings("ignore")
HERE = Path(__file__).resolve().parent
RESULTS = HERE.parent / "results"
REPO = HERE.parents[2]
sys.path.insert(0, str(REPO))
from src import config, external_data as ed          # noqa: E402  (read-only use)
from src.data import load_processed                    # noqa: E402
from src.schema import UCI_TO_CANONICAL                # noqa: E402

TIERS = {
    "pretest_7": (["age", "trestbps", "chol"], ["sex", "fbs"], ["cp", "restecg"]),
    "exercise_11": (["age", "trestbps", "chol", "thalach", "oldpeak"], ["sex", "fbs", "exang"],
                    ["cp", "restecg", "slope"]),
    "full_13": (["age", "trestbps", "chol", "thalach", "oldpeak"], ["sex", "fbs", "exang"],
                ["cp", "restecg", "slope", "ca", "thal"]),
}


def cohorts() -> dict:
    cle = load_processed(save=False)
    cle.loc[cle["ca"] == 4, "ca"] = np.nan          # Kaggle artefact codes for missing
    cle.loc[cle["thal"] == 0, "thal"] = np.nan
    out = {"Cleveland": (cle[config.FEATURES].astype(float), cle[config.TARGET].to_numpy())}
    for name in ed.SOURCES:
        _, y, raw = ed.load_cohort(name)
        X = raw[config.FEATURES].copy()
        for col, mapping in UCI_TO_CANONICAL.items():
            X[col] = X[col].map(mapping)
        out[name] = (X.astype(float), y.to_numpy())
    return out


def prep(tier):
    num, binary, cat = TIERS[tier]
    return ColumnTransformer([
        ("num", Pipeline([("i", SimpleImputer(strategy="median", add_indicator=True)),
                          ("s", StandardScaler())]), num),
        ("bin", SimpleImputer(strategy="most_frequent"), binary),
        ("cat", Pipeline([("i", SimpleImputer(strategy="most_frequent")),
                          ("o", OneHotEncoder(handle_unknown="ignore"))]), cat),
    ])


def run(name, spec, tier, held_out, data):
    from sklearn.base import clone
    from sklearn.model_selection import GridSearchCV, StratifiedKFold
    est, grid, _spline = spec
    if name == "spline_logreg":
        return None                                  # splines add little at n<1000; skipped
    Xtr = pd.concat([data[k][0] for k in data if k != held_out])
    ytr = np.concatenate([data[k][1] for k in data if k != held_out])
    Xte, yte = data[held_out]
    pipe = Pipeline([("prep", prep(tier)), ("clf", clone(est))])
    gs = GridSearchCV(pipe, grid, scoring="neg_log_loss",
                      cv=StratifiedKFold(3, shuffle=True, random_state=SEED), n_jobs=1).fit(Xtr, ytr)
    p = gs.predict_proba(Xte)[:, 1]
    m = M.core(yte, p)
    m.update({"model": name, "tier": tier, "held_out_site": held_out, "n": int(len(yte)),
              "prevalence": round(float(yte.mean()), 3), "mean_pred": round(float(p.mean()), 3),
              "roc_auc_ci": [round(v, 3) for v in M.bootstrap_ci(
                  yte, p, lambda a, b: M.core(a, b)["roc_auc"], n=500)]})
    return m


def main():
    data = cohorts()
    specs = model_specs()
    jobs = [(n, s, t, site) for t in TIERS for n, s in specs.items() for site in data]
    rows = [r for r in Parallel(n_jobs=7)(delayed(run)(*j, data) for j in jobs) if r]
    df = pd.DataFrame(rows)
    df.to_csv(RESULTS / "study_b_loso.csv", index=False)
    summary = (df.groupby(["tier", "model"])
                 .agg(mean_auc=("roc_auc", "mean"), mean_log_loss=("log_loss", "mean"),
                      mean_brier=("brier", "mean"), mean_cal_slope=("cal_slope", "mean"),
                      worst_site_auc=("roc_auc", "min"))
                 .round(3).reset_index())
    out = {"sites": {k: {"n": int(len(v[1])), "prevalence": round(float(v[1].mean()), 3)}
                     for k, v in data.items()},
           "summary_mean_over_held_out_sites": summary.to_dict(orient="records"),
           "note": "Leave-one-site-out. O/E and slope per site are in study_b_loso.csv. "
                   "Base rates differ 36%-94% across sites, so O/E mostly reflects prevalence shift."}
    (RESULTS / "study_b_results.json").write_text(json.dumps(out, indent=2) + "\n", encoding="utf-8")
    print(summary.to_string(index=False))


if __name__ == "__main__":
    main()
