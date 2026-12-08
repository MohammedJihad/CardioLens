"""Build the R2 validation cohorts exactly as defined in PROTOCOL_R2.md §3.

  data/processed/nhanes3_cvd10.csv.gz      NHANES III (1988-1994), 120-month horizon
  data/processed/nhanes0910_cvd9.csv.gz    NHANES 2009-2010, 108-month horizon
  results/r2_cohort_flow.json              participant flow + predictor summaries

    python research/cardiolens2/data/build_cohort_r2.py
"""
from __future__ import annotations

import json
import re

import numpy as np
import pandas as pd

from build_cohort import OUT, RAW, RESULTS, cycle_frame, lmf

N3 = RAW / "nhanes3"
N3_RACE = {1: "Non-Hispanic White", 2: "Non-Hispanic Black", 3: "Mexican American", 4: "Other"}
RACE_CONT = {1: "Mexican American", 2: "Other Hispanic", 3: "Non-Hispanic White",
             4: "Non-Hispanic Black", 5: "Other/Multiracial"}
PLAUSIBLE = {"sbp": (60, 300), "bmi": (10, 90), "total_chol": (50, 700), "hdl": (5, 250), "hba1c": (2, 20)}
SENTINELS = {888, 8888, 88888}


def sas_positions(layout: str, wanted: list[str]) -> dict[str, tuple[int, int]]:
    """Column positions from the INPUT statement of a CDC NHANES III .sas layout file."""
    text = (N3 / layout).read_text(encoding="latin-1")
    block = text[text.upper().index("INPUT"):]
    pos = {}
    for var, a, b in re.findall(r"^\s*([A-Z][A-Z0-9]*)\s+(\d+)(?:-(\d+))?\s*$", block, flags=re.M):
        if var in wanted and var not in pos:
            pos[var] = (int(a) - 1, int(b or a))
    missing = set(wanted) - set(pos)
    if missing:
        raise KeyError(f"{layout}: no position for {sorted(missing)}")
    return pos


def read_fixed(dat: str, layout: str, wanted: list[str]) -> pd.DataFrame:
    pos = sas_positions(layout, wanted)
    df = pd.read_fwf(N3 / dat, colspecs=[pos[v] for v in wanted], names=wanted,
                     dtype=str, na_values=["", "."])
    return df.apply(pd.to_numeric, errors="coerce")


def yes_no(s: pd.Series) -> pd.Series:
    return s.map({1.0: 1.0, 2.0: 0.0})


def clean(s: pd.Series, key: str) -> pd.Series:
    lo, hi = PLAUSIBLE[key]
    return s.where(~s.isin(SENTINELS) & s.between(lo, hi))


def nhanes3() -> tuple[pd.DataFrame, list]:
    adult = read_fixed("adult.dat", "adult.sas",
                       ["SEQN", "DMARETHN", "HSSEX", "HSAGEIR", "WTPFEX6", "HAC1C", "HAC1D", "HAD1",
                        "HAD3", "HAD4", "HAE2", "HAE5A", "HAF10", "HAR1", "HAR3"])
    exam = read_fixed("exam.dat", "exam.sas", ["SEQN", "PEP6G1", "PEP6H1", "PEP6I1", "BMPBMI"])
    lab = read_fixed("lab.dat", "lab.sas", ["SEQN", "TCP", "HDP", "GHP"])
    df = adult.merge(exam, on="SEQN", how="left").merge(lab, on="SEQN", how="left")
    df = df.merge(pd.read_fwf(N3 / "NHANES_III_MORT_2019_PUBLIC.dat",
                              colspecs=[(0, 6), (14, 15), (15, 16), (16, 19), (42, 45), (45, 48)],
                              names=["SEQN", "eligstat", "mortstat", "ucod_leading", "permth_int",
                                     "permth_exm"], dtype=str, na_values=["", "."]
                              ).apply(pd.to_numeric, errors="coerce"), on="SEQN", how="left")

    sbp_reads = pd.concat([clean(df[c], "sbp") for c in ("PEP6G1", "PEP6H1", "PEP6I1")], axis=1)
    told_hbp = yes_no(df["HAE2"])
    ever = yes_no(df["HAR1"])
    preg_only = (df["HAD3"] == 1) & (df["HAD4"] == 2)
    feat = pd.DataFrame({
        "seqn": df["SEQN"], "age": df["HSAGEIR"], "male": (df["HSSEX"] == 1).astype(int),
        "race_ethnicity": df["DMARETHN"].map(N3_RACE), "survey_weight": df["WTPFEX6"],
        "sbp": sbp_reads.mean(axis=1),
        "bp_med": np.where(df["HAE5A"] == 1, 1.0, np.where(told_hbp.notna(), 0.0, np.nan)),
        "smoker": np.where(ever == 0, 0.0, np.where(df["HAR3"] == 1, 1.0,
                                                    np.where(df["HAR3"] == 2, 0.0, np.nan))),
        "diabetes": np.where(preg_only, 0.0, yes_no(df["HAD1"])),
        "bmi": clean(df["BMPBMI"], "bmi"), "total_chol": clean(df["TCP"], "total_chol"),
        "hdl": clean(df["HDP"], "hdl"), "hba1c": clean(df["GHP"], "hba1c"),
        "prior_cvd": ((df["HAF10"] == 1) | (df["HAC1C"] == 1) | (df["HAC1D"] == 1)).astype(float),
        "eligstat": df["eligstat"], "mortstat": df["mortstat"],
        "ucod_leading": df["ucod_leading"], "permth_exm": df["permth_exm"]})
    return feat, [("all NHANES III adult-file participants (17+)", len(feat))]


def nhanes0910() -> tuple[pd.DataFrame, list]:
    f = dict(demo="DEMO_F", bpx="BPX_F", bpq="BPQ_F", smq="SMQ_F", diq="DIQ_F", bmx="BMX_F", mcq="MCQ_F",
             tc=("TCHOL_F", "LBXTC"), hdl=("HDL_F", "LBDHDD"), a1c=("GHB_F", "LBXGH"))
    df = cycle_frame(2009, f)
    feat = pd.DataFrame({
        "seqn": df["SEQN"], "age": df["RIDAGEYR"], "male": (df["RIAGENDR"] == 1).astype(int),
        "race_ethnicity": df["RIDRETH1"].map(RACE_CONT), "sbp": df["sbp"], "bp_med": df["bp_med"],
        "smoker": df["smoker"], "diabetes": df["diabetes"], "bmi": df["BMXBMI"],
        "total_chol": df["total_chol"], "hdl": df["hdl"], "hba1c": df["hba1c"],
        "prior_cvd": df["prior_cvd"], "eligstat": df["eligstat"], "mortstat": df["mortstat"],
        "ucod_leading": df["ucod_leading"], "permth_exm": df["permth_exm"]})
    return feat, [("all NHANES 2009-2010 participants", len(feat))]


def apply_protocol(df: pd.DataFrame, flow: list, horizon: int) -> pd.DataFrame:
    df = df[df["age"].between(40, 79)]
    flow.append(("aged 40-79", len(df)))
    df = df[df["eligstat"] == 1]
    flow.append(("eligible for mortality linkage", len(df)))
    df = df[df["permth_exm"].notna()]
    flow.append(("examined (follow-up from exam available)", len(df)))
    df = df[df["prior_cvd"] != 1]
    flow.append(("no self-reported prior CVD (cohort-specific items, see protocol)", len(df)))
    df = df[~((df["mortstat"] == 0) & (df["permth_exm"] < horizon))]
    flow.append((f"with >={horizon} months follow-up if alive", len(df)))
    out = df.drop(columns=["eligstat", "prior_cvd"]).copy()
    out["cvd_death"] = ((df["mortstat"] == 1) & df["ucod_leading"].isin([1, 5])
                        & (df["permth_exm"] <= horizon)).astype(int)
    out["any_death"] = ((df["mortstat"] == 1) & (df["permth_exm"] <= horizon)).astype(int)
    return out.drop(columns=["mortstat", "ucod_leading", "permth_exm"])


def summary(out: pd.DataFrame, flow: list, horizon: int) -> dict:
    cols = ["age", "sbp", "bmi", "total_chol", "hdl", "hba1c", "male", "bp_med", "smoker", "diabetes"]
    return {"horizon_months": horizon,
            "flow": [{"step": s, "n": int(n)} for s, n in flow],
            "n": int(len(out)), "cvd_deaths": int(out["cvd_death"].sum()),
            "other_deaths": int((out["any_death"] - out["cvd_death"]).sum()),
            "predictor_mean": {c: round(float(out[c].mean()), 3) for c in cols},
            "missing_pct": {c: round(float(out[c].isna().mean() * 100), 1) for c in cols},
            "race_ethnicity_n": out["race_ethnicity"].value_counts(dropna=False).to_dict()}


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    report = {}
    for key, fn, horizon, fname in (("nhanes3", nhanes3, 120, "nhanes3_cvd10.csv.gz"),
                                    ("nhanes_2009_2010", nhanes0910, 108, "nhanes0910_cvd9.csv.gz")):
        raw, flow = fn()
        out = apply_protocol(raw, flow, horizon)
        out.to_csv(OUT / fname, index=False, compression="gzip")
        report[key] = summary(out, flow, horizon)
    (RESULTS / "r2_cohort_flow.json").write_text(json.dumps(report, indent=2, default=str) + "\n",
                                                 encoding="utf-8")
    print(json.dumps(report, indent=2, default=str))


if __name__ == "__main__":
    main()
