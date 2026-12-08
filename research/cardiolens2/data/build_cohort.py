"""Build the Study A analysis cohort exactly as defined in PROTOCOL.md §2.

Writes data/processed/nhanes_cvd10.csv.gz and results/cohort_flow.json (the
participant flow, i.e. how many people each eligibility step removed).

    python research/cardiolens2/data/build_cohort.py
"""
from __future__ import annotations

import json
from pathlib import Path

import numpy as np
import pandas as pd

HERE = Path(__file__).resolve().parent
RAW, OUT = HERE / "raw", HERE / "processed"
RESULTS = HERE.parent / "results"

CYCLE_FILES = {
    1999: dict(demo="DEMO", bpx="BPX", bpq="BPQ", smq="SMQ", diq="DIQ", bmx="BMX", mcq="MCQ",
               tc=("LAB13", "LBXTC"), hdl=("LAB13", "LBDHDL"), a1c=("LAB10", "LBXGH")),
    2001: dict(demo="DEMO_B", bpx="BPX_B", bpq="BPQ_B", smq="SMQ_B", diq="DIQ_B", bmx="BMX_B", mcq="MCQ_B",
               tc=("L13_B", "LBXTC"), hdl=("L13_B", "LBDHDL"), a1c=("L10_B", "LBXGH")),
    2003: dict(demo="DEMO_C", bpx="BPX_C", bpq="BPQ_C", smq="SMQ_C", diq="DIQ_C", bmx="BMX_C", mcq="MCQ_C",
               tc=("L13_C", "LBXTC"), hdl=("L13_C", "LBXHDD"), a1c=("L10_C", "LBXGH")),
    2005: dict(demo="DEMO_D", bpx="BPX_D", bpq="BPQ_D", smq="SMQ_D", diq="DIQ_D", bmx="BMX_D", mcq="MCQ_D",
               tc=("TCHOL_D", "LBXTC"), hdl=("HDL_D", "LBDHDD"), a1c=("GHB_D", "LBXGH")),
    2007: dict(demo="DEMO_E", bpx="BPX_E", bpq="BPQ_E", smq="SMQ_E", diq="DIQ_E", bmx="BMX_E", mcq="MCQ_E",
               tc=("TCHOL_E", "LBXTC"), hdl=("HDL_E", "LBDHDD"), a1c=("GHB_E", "LBXGH")),
}
DEV_CYCLES = {1999, 2001, 2003}           # development
VAL_CYCLES = {2005, 2007}                 # temporal validation (used once)
RACE = {1: "Mexican American", 2: "Other Hispanic", 3: "Non-Hispanic White",
        4: "Non-Hispanic Black", 5: "Other/Multiracial"}


def xpt(name: str) -> pd.DataFrame:
    return pd.read_sas(RAW / f"{name}.xpt", format="xport")


def lmf(year: int) -> pd.DataFrame:
    """Fixed-width layout from CDC's R_ReadInProgramAllSurveys.R (NHANES block)."""
    colspecs = [(0, 6), (14, 15), (15, 16), (16, 19), (42, 45), (45, 48)]
    names = ["SEQN", "eligstat", "mortstat", "ucod_leading", "permth_int", "permth_exm"]
    df = pd.read_fwf(RAW / f"NHANES_{year}_{year + 1}_MORT_2019_PUBLIC.dat",
                     colspecs=colspecs, names=names, na_values=["", "."], dtype=str)
    return df.apply(pd.to_numeric, errors="coerce")


def yes_no(s: pd.Series) -> pd.Series:
    """NHANES 1=yes, 2=no, 7/9=refused/don't know -> 1 / 0 / NaN."""
    return s.map({1.0: 1.0, 2.0: 0.0})


def cycle_frame(year: int, f: dict) -> pd.DataFrame:
    d = xpt(f["demo"])[["SEQN", "RIDAGEYR", "RIAGENDR", "RIDRETH1"]]
    bpx = xpt(f["bpx"])
    sbp_cols = [c for c in bpx.columns if c.startswith("BPXSY")]
    bpx["sbp"] = bpx[sbp_cols].where(bpx[sbp_cols] > 0).mean(axis=1)
    bpq = xpt(f["bpq"])
    told_hbp = yes_no(bpq["BPQ020"])
    # BPQ050A is only asked of people told to take BP medicine; others are not on it.
    bpq["bp_med"] = np.where(bpq["BPQ050A"] == 1, 1.0, np.where(told_hbp.notna(), 0.0, np.nan))
    smq = xpt(f["smq"])
    ever = yes_no(smq["SMQ020"])
    smq["smoker"] = np.where(ever == 0, 0.0,
                             np.where(smq["SMQ040"].isin([1, 2]), 1.0,
                                      np.where(smq["SMQ040"] == 3, 0.0, np.nan)))
    diq = xpt(f["diq"])
    diq["diabetes"] = diq["DIQ010"].map({1.0: 1.0, 2.0: 0.0, 3.0: 0.0})   # 3 = borderline
    mcq = xpt(f["mcq"])
    cvd_cols = ["MCQ160B", "MCQ160C", "MCQ160D", "MCQ160E", "MCQ160F"]  # CHF, CHD, angina, MI, stroke
    mcq["prior_cvd"] = (mcq[cvd_cols] == 1).any(axis=1).astype(float)
    bmx = xpt(f["bmx"])[["SEQN", "BMXBMI"]]

    df = (d.merge(bpx[["SEQN", "sbp"]], on="SEQN", how="left")
           .merge(bpq[["SEQN", "bp_med"]], on="SEQN", how="left")
           .merge(smq[["SEQN", "smoker"]], on="SEQN", how="left")
           .merge(diq[["SEQN", "diabetes"]], on="SEQN", how="left")
           .merge(mcq[["SEQN", "prior_cvd"]], on="SEQN", how="left")
           .merge(bmx, on="SEQN", how="left"))
    for key, out in (("tc", "total_chol"), ("hdl", "hdl"), ("a1c", "hba1c")):
        fname, var = f[key]
        lab = xpt(fname)[["SEQN", var]].rename(columns={var: out})
        df = df.merge(lab, on="SEQN", how="left")
    df = df.merge(lmf(year), on="SEQN", how="left")
    df["cycle"] = year
    return df


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    RESULTS.mkdir(parents=True, exist_ok=True)
    df = pd.concat([cycle_frame(y, f) for y, f in CYCLE_FILES.items()], ignore_index=True)
    flow = [("all NHANES participants, 1999-2008", len(df))]

    df = df[(df["RIDAGEYR"] >= 40) & (df["RIDAGEYR"] <= 79)]
    flow.append(("aged 40-79 at exam", len(df)))
    df = df[df["eligstat"] == 1]
    flow.append(("eligible for mortality linkage", len(df)))
    df = df[df["permth_exm"].notna()]
    flow.append(("examined (follow-up from exam available)", len(df)))
    df = df[df["prior_cvd"] != 1]
    flow.append(("no self-reported prior CHD/angina/MI/HF/stroke", len(df)))

    cvd_death = (df["mortstat"] == 1) & df["ucod_leading"].isin([1, 5]) & (df["permth_exm"] <= 120)
    alive_short = (df["mortstat"] == 0) & (df["permth_exm"] < 120)
    df = df[~alive_short]
    flow.append(("with >=120 months follow-up if alive", len(df)))

    out = pd.DataFrame({
        "seqn": df["SEQN"].astype(int), "cycle": df["cycle"].astype(int),
        "split": np.where(df["cycle"].isin(DEV_CYCLES), "development", "temporal_validation"),
        "age": df["RIDAGEYR"], "male": (df["RIAGENDR"] == 1).astype(int),
        "race_ethnicity": df["RIDRETH1"].map(RACE),     # for fairness audit only, NOT a predictor
        "sbp": df["sbp"], "bp_med": df["bp_med"], "smoker": df["smoker"],
        "diabetes": df["diabetes"], "bmi": df["BMXBMI"],
        "total_chol": df["total_chol"], "hdl": df["hdl"], "hba1c": df["hba1c"],
        "cvd_death_10y": cvd_death.loc[df.index].astype(int),
        "any_death_10y": ((df["mortstat"] == 1) & (df["permth_exm"] <= 120)).astype(int),
    })
    out.to_csv(OUT / "nhanes_cvd10.csv.gz", index=False, compression="gzip")

    summary = {
        "flow": [{"step": s, "n": int(n)} for s, n in flow],
        "by_split": {
            split: {"n": int(len(g)), "cvd_deaths_10y": int(g["cvd_death_10y"].sum()),
                    "cvd_death_rate": round(float(g["cvd_death_10y"].mean()), 4),
                    "other_deaths_10y": int((g["any_death_10y"] - g["cvd_death_10y"]).sum())}
            for split, g in out.groupby("split")
        },
        "missing_pct": {c: round(float(out[c].isna().mean() * 100), 1)
                        for c in ["sbp", "bp_med", "smoker", "diabetes", "bmi",
                                  "total_chol", "hdl", "hba1c"]},
    }
    (RESULTS / "cohort_flow.json").write_text(json.dumps(summary, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(summary, indent=2))


if __name__ == "__main__":
    main()
