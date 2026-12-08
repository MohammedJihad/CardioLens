"""Export CardioLens 2.0 research results to the website (frontend/src/data/v2/).

Every number the site shows for 2.0 comes from this script, which only READS
saved results, frozen models and the processed cohorts. It never fits a model.
Record-level data is never exported: cohorts are summarised as counts,
histograms and percentiles, and predictions as fine-grained bins.

    python research/cardiolens2/export_site_data.py

Needs data/processed/*.csv.gz (rebuild with data/build_cohort*.py) for the
cohort summaries; everything else comes from committed result files.
"""
from __future__ import annotations

import hashlib
import json
import math
from pathlib import Path

import joblib
import numpy as np
import pandas as pd

HERE = Path(__file__).resolve().parent
REPO = HERE.parents[1]
RES = HERE / "results"
PROC = HERE / "data" / "processed"
FROZEN = RES / "r2_frozen_models"
OUT = REPO / "frontend" / "src" / "data" / "v2"
GH = "https://github.com/MohammedJihad/CardioLens/blob/main/"

CONT = {"tier0_office": ["age", "sbp", "bmi"], "tier1_labs": ["age", "sbp", "bmi", "total_chol", "hdl", "hba1c"]}
BIN = ["male", "bp_med", "smoker", "diabetes"]
MODEL_LABEL = {"logreg": "Logistic regression", "spline_logreg": "Spline logistic regression",
               "random_forest": "Random forest", "xgboost": "XGBoost", "lightgbm": "LightGBM",
               "catboost": "CatBoost", "logreg_balanced": "Logistic regression (balanced weights)",
               "lightgbm_balanced": "LightGBM (balanced weights)"}
SUMMARY_KEYS = ["roc_auc", "roc_auc_ci", "log_loss", "log_loss_ci", "brier", "scaled_brier", "pr_auc",
                "cal_slope", "cal_intercept", "o_e", "ece", "mean_pred", "max_pred", "prevalence",
                "n", "events", "share_pred_gt_0_3", "top_decile_observed", "top_decile_predicted",
                "sens_at_7_5pct", "spec_at_7_5pct", "accuracy_at_0_5_for_reference_only",
                "net_benefit_0.05", "net_benefit_0.075", "net_benefit_0.1", "net_benefit_0.2",
                "net_benefit_treat_all_0.05", "net_benefit_treat_all_0.075", "net_benefit_treat_all_0.1",
                "net_benefit_treat_all_0.2", "cal_slope_ci", "o_e_ci", "reliability"]


def rnd(x, d=5):
    if isinstance(x, float):
        return None if math.isnan(x) else round(x, d)
    if isinstance(x, (list, tuple)):
        return [rnd(v, d) for v in x]
    if isinstance(x, dict):
        return {k: rnd(v, d) for k, v in x.items()}
    if isinstance(x, (np.floating,)):
        return round(float(x), d)
    if isinstance(x, (np.integer,)):
        return int(x)
    return x


def pick(m: dict) -> dict:
    return {k: rnd(m[k]) for k in SUMMARY_KEYS if k in m}


def write(name: str, obj) -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    (OUT / name).write_text(json.dumps(obj, indent=1, ensure_ascii=False) + "\n", encoding="utf-8")
    print("wrote", name)


def sha(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


# --------------------------------------------------------------------------- model
def model_export():
    manifest = json.loads((FROZEN / "MANIFEST.json").read_text(encoding="utf-8"))
    nh = pd.read_csv(PROC / "nhanes_cvd10.csv.gz")
    out = {"source": GH + "research/cardiolens2/results/r2_frozen_models/", "fitted_on": manifest["fitted_on"],
           "task": "10-year cardiovascular death (UCOD 001 heart disease or 005 cerebrovascular) among "
                   "adults aged 40-79 without self-reported prior cardiovascular disease, NHANES 1999-2008 "
                   "with 2019 public-use linked mortality",
           "tiers": {}}
    for tier in CONT:
        coef = json.loads((FROZEN / f"logreg__{tier}__coefficients.json").read_text(encoding="utf-8"))
        jl = FROZEN / f"logreg__{tier}__all.joblib"
        assert sha(jl) == manifest["models"][jl.name]["sha256"], "frozen model hash mismatch"
        pipe = joblib.load(jl)
        p = pipe.predict_proba(nh)[:, 1]
        bands = {}
        for lo, hi in ((40, 49), (50, 59), (60, 69), (70, 79)):
            idx = nh["age"].between(lo, hi).to_numpy()
            bands[f"{lo}-{hi}"] = {"n": int(idx.sum()),
                                   "percentiles": rnd(np.percentile(p[idx], np.arange(1, 100)).tolist(), 7)}
        coef.update({
            "model_file": jl.name, "model_sha256": manifest["models"][jl.name]["sha256"],
            "C": manifest["models"][jl.name]["params"]["clf__C"],
            "reference_population": {"n": int(len(nh)), "percentiles": rnd(np.percentile(p, np.arange(1, 100)).tolist(), 7),
                                     "by_age_band": bands, "mean_score": rnd(float(p.mean()), 6),
                                     "observed_rate": rnd(float(nh["cvd_death_10y"].mean()), 6)},
        })
        out["tiers"][tier] = coef
    write("model-lr.json", out)
    return out


def parity_fixtures():
    """Inputs + sklearn outputs that the TypeScript engine must reproduce exactly."""
    rng = np.random.default_rng(20261206)
    n = 400
    df = pd.DataFrame({
        "age": rng.integers(40, 80, n).astype(float), "sbp": rng.uniform(85, 220, n).round(1),
        "bmi": rng.uniform(16, 55, n).round(1), "total_chol": rng.uniform(110, 360, n).round(0),
        "hdl": rng.uniform(20, 110, n).round(0), "hba1c": rng.uniform(4.2, 12, n).round(1),
        **{b: rng.integers(0, 2, n).astype(float) for b in BIN}})
    for col in ["sbp", "bmi", "total_chol", "hdl", "hba1c", "bp_med", "smoker", "diabetes"]:
        df.loc[rng.random(n) < 0.12, col] = np.nan
    # edge cases: extremes and everything missing
    edge = pd.DataFrame([
        dict(age=40, sbp=90, bmi=18, total_chol=120, hdl=100, hba1c=4.5, male=0, bp_med=0, smoker=0, diabetes=0),
        dict(age=79, sbp=220, bmi=50, total_chol=350, hdl=25, hba1c=11.5, male=1, bp_med=1, smoker=1, diabetes=1),
        dict(age=60, sbp=np.nan, bmi=np.nan, total_chol=np.nan, hdl=np.nan, hba1c=np.nan, male=1,
             bp_med=np.nan, smoker=np.nan, diabetes=np.nan)])
    df = pd.concat([df, edge], ignore_index=True)
    rows = []
    pipes = {t: joblib.load(FROZEN / f"logreg__{t}__all.joblib") for t in CONT}
    preds = {t: pipes[t].predict_proba(df)[:, 1] for t in CONT}
    for i, r in df.iterrows():
        rows.append({"input": {k: (None if pd.isna(v) else float(v)) for k, v in r.items()},
                     **{f"expected_{t}": float(preds[t][i]) for t in CONT}})
    write("parity-fixtures.json", {"generator": "research/cardiolens2/export_site_data.py",
                                   "tolerance": 1e-9, "cases": rows})


# --------------------------------------------------------------------------- studies
def studies_export():
    a = json.loads((RES / "study_a_results.json").read_text(encoding="utf-8"))
    r2 = json.loads((RES / "r2_results.json").read_text(encoding="utf-8"))
    b = json.loads((RES / "study_b_results.json").read_text(encoding="utf-8"))
    loso = pd.read_csv(RES / "study_b_loso.csv")
    sample = json.loads((RES / "sample_size_check.json").read_text(encoding="utf-8"))

    study_a = {
        "source": GH + "research/cardiolens2/results/study_a_results.json",
        "protocol": GH + "research/cardiolens2/PROTOCOL.md",
        "n_dev": a["n_dev"], "n_val": a["n_val"], "events_dev": a["events_dev"], "events_val": a["events_val"],
        "cv_repeats": a["cv_repeats"],
        "selection": {t: {"selected": s["selected"], "best_by_log_loss": s["best_by_log_loss"],
                          "within_1se": s["within_1se"], "reason": s["reason"], "table": rnd(s["table"])}
                      for t, s in a["selection"].items()},
        "temporal_validation": [{"model": r["model"], "tier": r["tier"], "params": r["best_params"],
                                 "raw": pick(r["raw"]), "platt": pick(r["platt"])} for r in a["temporal_validation"]],
        "imbalance_arms": [{"model": r["model"], "tier": r["tier"], "raw": pick(r["raw"])} for r in a["imbalance_arms"]],
        "tier_comparison": rnd(a["tier_comparison"]), "vs_logreg": rnd(a["vs_logreg"]),
        "subgroups": rnd(a["subgroups"]),
        "complete_case": [{"tier": r["tier"], "raw": pick(r["raw"])} for r in a["complete_case_logreg_tier1"]],
        "sample_size": rnd(sample),
    }
    r2_out = {"source": GH + "research/cardiolens2/results/r2_results.json",
              "protocol": GH + "research/cardiolens2/PROTOCOL_R2.md",
              "report": GH + "research/cardiolens2/REPORT_R2_AR.md", "primary_model": r2["primary_model"],
              "cohorts": {}}
    for key, c in r2["cohorts"].items():
        cc = {"label": c["label"], "n": c["n"], "events": c["events"], "observed_rate": rnd(c["observed_rate"]),
              "models": {k.replace(".joblib", ""): pick(v) for k, v in c["models"].items()},
              "paired_vs_logreg": {k.replace(".joblib", ""): rnd(v) for k, v in c["paired_vs_logreg"].items()},
              "logreg_tier1_minus_tier0": rnd(c["logreg_tier1_minus_tier0"])}
        for opt in ("subgroups_primary", "survey_weighted_primary", "gates", "supporting_check"):
            if opt in c:
                cc[opt] = rnd(c[opt])
        if "recalibration_in_the_large" in c:
            cc["recalibration_in_the_large"] = {
                k.replace(".joblib", ""): {"era_drift_odds_ratio": rnd(v["era_drift_odds_ratio"]),
                                           "full_sample_shift_logit": rnd(v["full_sample_shift_logit"]),
                                           "half_sample_shifts": rnd(v["half_sample_shifts"]),
                                           "metrics": pick(v["metrics"])} for k, v in c["recalibration_in_the_large"].items()}
        if "complete_case_primary" in c:
            cc["complete_case_primary"] = pick(c["complete_case_primary"])
        r2_out["cohorts"][key] = cc
    loso["roc_auc_ci"] = loso["roc_auc_ci"].map(json.loads)
    study_b = {"source": GH + "research/cardiolens2/results/study_b_results.json",
               "sites": b["sites"], "summary": rnd(b["summary_mean_over_held_out_sites"]),
               "loso": rnd(loso.to_dict(orient="records"))}
    write("studies.json", {"study_a": study_a, "r2": r2_out, "study_b": study_b,
                           "labels": MODEL_LABEL})


# --------------------------------------------------------------------------- cohorts
def hist(s: pd.Series, lo: float, hi: float, step: float):
    edges = np.arange(lo, hi + step, step)
    v = s.dropna().clip(lo, hi - 1e-9)
    counts, _ = np.histogram(v, bins=edges)
    return {"edges": rnd(edges.tolist(), 3), "counts": counts.tolist()}


HIST = {"age": (40, 80, 2.5), "sbp": (80, 220, 5), "bmi": (14, 56, 2), "total_chol": (100, 380, 10),
        "hdl": (15, 125, 5), "hba1c": (4, 12, 0.25)}


def nhanes_summary(df: pd.DataFrame, outcome: str) -> dict:
    return {
        "n": int(len(df)), "events": int(df[outcome].sum()),
        "event_rate": rnd(float(df[outcome].mean())),
        "means": {c: rnd(float(df[c].mean()), 3) for c in list(HIST) + BIN},
        "missing_pct": {c: rnd(float(df[c].isna().mean() * 100), 2) for c in list(HIST) + BIN},
        "histograms": {c: hist(df[c], *HIST[c]) for c in HIST},
        "by_sex_events": {s: int(df.loc[df["male"] == m, outcome].sum()) for s, m in (("female", 0), ("male", 1))},
        "race_ethnicity_n": {str(k): int(v) for k, v in df["race_ethnicity"].value_counts(dropna=False).items()},
    }


UCI_COLS = ["age", "sex", "cp", "trestbps", "chol", "fbs", "restecg", "thalach", "exang", "oldpeak",
            "slope", "ca", "thal", "num"]


def uci_summary(df: pd.DataFrame) -> dict:
    df = df.copy()
    df["chol"] = df["chol"].where(df["chol"] > 0)          # zeros mean missing (Switzerland)
    feats = UCI_COLS[:-1]
    return {"n": int(len(df)), "disease_rate": rnd(float((df["num"] > 0).mean())),
            "male_pct": rnd(float((df["sex"] == 1).mean() * 100), 1),
            "mean_age": rnd(float(df["age"].mean()), 1),
            "missing_pct": {c: rnd(float(df[c].isna().mean() * 100), 1) for c in feats},
            "age_hist": hist(df["age"], 25, 80, 5), "chol_hist": hist(df["chol"], 100, 600, 25)}


def cohorts_export():
    nh = pd.read_csv(PROC / "nhanes_cvd10.csv.gz")
    n3 = pd.read_csv(PROC / "nhanes3_cvd10.csv.gz")
    n9 = pd.read_csv(PROC / "nhanes0910_cvd9.csv.gz")
    flow_a = json.loads((RES / "cohort_flow.json").read_text(encoding="utf-8"))
    flow_r2 = json.loads((RES / "r2_cohort_flow.json").read_text(encoding="utf-8"))
    cle = pd.read_csv(REPO / "data/raw/heart_cleveland.csv", encoding="utf-8-sig")
    cle_rows = {"n": int(len(cle)), "disease_rate": rnd(float(1 - cle["target"].mean())),   # Kaggle label is inverted (src/data.py)
                "male_pct": rnd(float((cle["sex"] == 1).mean() * 100), 1),
                "mean_age": rnd(float(cle["age"].mean()), 1),
                # Kaggle artefact codes ca=4 and thal=0 stand for values missing in UCI (see provenance.json).
                "missing_pct": {c: rnd(float(((cle[c] == 4) if c == "ca" else (cle[c] == 0) if c == "thal"
                                              else cle[c].isna()).mean() * 100), 1)
                                for c in cle.columns if c != "target"},
                "age_hist": hist(cle["age"], 25, 80, 5), "chol_hist": hist(cle["chol"], 100, 600, 25)}
    uci = {}
    for key, fname in (("hungarian", "hungarian.data"), ("va_long_beach", "va.data"), ("switzerland", "switzerland.data")):
        df = pd.read_csv(REPO / "data/external" / fname, header=None, names=UCI_COLS, na_values="?",
                         skiprows=lambda i: i == 0 and fname == "hungarian.data")
        df = df.apply(pd.to_numeric, errors="coerce")
        uci[key] = uci_summary(df)
    out = {
        "nhanes_1999_2008": {"label": "NHANES 1999–2008", "role": "Development (1999–2004) + temporal validation (2005–2008)",
                             "years": "1999–2008", "horizon_months": 120, "flow": flow_a["flow"],
                             "by_split": flow_a["by_split"], **nhanes_summary(nh, "cvd_death_10y")},
        "nhanes3": {"label": "NHANES III", "role": "R2 primary external validation", "years": "1988–1994",
                    "horizon_months": 120, "flow": flow_r2["nhanes3"]["flow"], **nhanes_summary(n3, "cvd_death")},
        "nhanes_2009_2010": {"label": "NHANES 2009–2010", "role": "R2 supporting external validation",
                             "years": "2009–2010", "horizon_months": 108, "flow": flow_r2["nhanes_2009_2010"]["flow"],
                             **nhanes_summary(n9, "cvd_death")},
        "uci_cleveland": {"label": "UCI Cleveland (Kaggle copy)", "role": "CardioLens 1.x training data; Study B site",
                          "years": "1981–1984", **cle_rows},
        **{k: {"label": lab, "role": "CardioLens 1.x external validation; Study B site", "years": "1983–1987", **v}
           for (k, v), lab in zip(uci.items(), ("UCI Hungarian", "UCI VA Long Beach", "UCI Switzerland"))},
    }
    write("cohorts.json", out)


# --------------------------------------------------------------------------- calibration bins
def bins(y: np.ndarray, p: np.ndarray, nb: int = 60) -> dict:
    """Prediction/outcome pairs aggregated into equal-width logit bins (no record-level data)."""
    eps = 1e-6
    lg = np.log(np.clip(p, eps, 1 - eps) / (1 - np.clip(p, eps, 1 - eps)))
    edges = np.linspace(-9, 2, nb + 1)
    idx = np.clip(np.digitize(lg, edges) - 1, 0, nb - 1)
    rows = []
    for k in range(nb):
        m = idx == k
        if m.sum():
            rows.append([int(m.sum()), int(y[m].sum()), round(float(lg[m].mean()), 5)])
    return {"bins": rows, "n": int(len(y)), "events": int(y.sum())}


def calibration_export():
    a = np.load(RES / "study_a_val_predictions.npz")
    r = np.load(RES / "r2_nhanes3_predictions.npz")
    ya, yr = a["y"].astype(int), r["y"].astype(int)
    arms = {
        "temporal_logreg_tier0": ("NHANES 2005–08 · logistic regression · office", ya, a["logreg__tier0_office__raw"]),
        "temporal_logreg_tier1": ("NHANES 2005–08 · logistic regression · + labs", ya, a["logreg__tier1_labs__raw"]),
        "temporal_logreg_balanced_tier1": ("NHANES 2005–08 · logistic regression, balanced weights", ya,
                                           a["logreg_balanced__tier1_labs__raw"]),
        "temporal_lightgbm_tier1": ("NHANES 2005–08 · LightGBM", ya, a["lightgbm__tier1_labs__raw"]),
        "temporal_lightgbm_balanced_tier1": ("NHANES 2005–08 · LightGBM, balanced weights", ya,
                                             a["lightgbm_balanced__tier1_labs__raw"]),
        "temporal_spline_tier1": ("NHANES 2005–08 · spline logistic regression", ya, a["spline_logreg__tier1_labs__raw"]),
        "nhanes3_primary_raw": ("NHANES III · primary model, as frozen", yr, r["logreg__tier0_office__all"]),
        "nhanes3_primary_recal": ("NHANES III · primary model, era-recalibrated", yr, r["primary_recal"]),
    }
    write("calibration-bins.json", {"note": "Equal-width logit bins of (prediction, outcome) pairs. Exact metrics "
                                            "come from studies.json; values recomputed from bins are approximate.",
                                    "arms": {k: {"label": lab, **bins(y, p)} for k, (lab, y, p) in arms.items()}})


# --------------------------------------------------------------------------- legacy 1.x
def legacy_export():
    """Before/after the December 2026 encoding correction, read from the archived and current CSVs."""
    def read(path: Path):
        df = pd.read_csv(path)
        df["roc_auc_ci"] = df["roc_auc_ci"].map(json.loads)
        return {r["cohort"]: rnd(r) for r in df.to_dict(orient="records")}
    before = read(REPO / "reports/superseded/2026-12_external_encoding_bug/external_validation_metrics.csv")
    after = read(REPO / "reports/external_validation_metrics.csv")
    prov = json.loads((REPO / "docs/evolution/provenance.json").read_text(encoding="utf-8"))
    write("legacy.json", {
        "sources": {"before": GH + "reports/superseded/2026-12_external_encoding_bug/external_validation_metrics.csv",
                    "after": GH + "reports/external_validation_metrics.csv",
                    "provenance": GH + "docs/evolution/provenance.json"},
        "external": [{"cohort": c, "before": before[c], "after": after[c]} for c in after],
        "provenance": {"rows": prov["rows"], "uniquely_matched": prov["uniquely_matched"], "mappings": prov["mappings"]},
    })


def main():
    legacy_export()
    model_export()
    parity_fixtures()
    studies_export()
    cohorts_export()
    calibration_export()


if __name__ == "__main__":
    main()
