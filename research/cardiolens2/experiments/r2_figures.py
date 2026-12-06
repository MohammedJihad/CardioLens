"""Figures for the R2 report, from saved results only.

    python research/cardiolens2/experiments/r2_figures.py
"""
from __future__ import annotations

import json
from pathlib import Path

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt  # noqa: E402

RESULTS = Path(__file__).resolve().parents[1] / "results"
FIG = RESULTS / "figures"
NAVY, TEAL, CORAL, MUTED = "#1F2A44", "#2E8F83", "#C2634F", "#5B6068"
PRIMARY = "logreg__tier0_office__all.joblib"


def main():
    r2 = json.loads((RESULTS / "r2_results.json").read_text(encoding="utf-8"))
    sa = json.loads((RESULTS / "study_a_results.json").read_text(encoding="utf-8"))
    FIG.mkdir(parents=True, exist_ok=True)

    # 1) Primary model AUC across the three validation settings.
    tv = next(r for r in sa["temporal_validation"] if r["model"] == "logreg" and r["tier"] == "tier0_office")["raw"]
    rows = [("Temporal (2005–08)\nStudy A, dev-only fit", tv["roc_auc"], tv["roc_auc_ci"]),
            ("NHANES III (1988–94)\nexternal, primary", *(lambda m: (m["roc_auc"], m["roc_auc_ci"]))(
                r2["cohorts"]["nhanes3"]["models"][PRIMARY])),
            ("NHANES 2009–10\nexternal, 9-year", *(lambda m: (m["roc_auc"], m["roc_auc_ci"]))(
                r2["cohorts"]["nhanes_2009_2010"]["models"][PRIMARY]))]
    fig, ax = plt.subplots(figsize=(6.4, 3.2))
    for i, (lab, auc, (lo, hi)) in enumerate(rows):
        ax.errorbar(auc, i, xerr=[[auc - lo], [hi - auc]], fmt="o", color=NAVY, capsize=4)
        ax.text(hi + 0.005, i, f"{auc:.3f} [{lo:.3f}–{hi:.3f}]", va="center", fontsize=8)
    ax.axvline(0.70, color=CORAL, ls="--", lw=1, label="gate G1: CI lower bound ≥ 0.70")
    ax.set_yticks(range(len(rows)), [r[0] for r in rows], fontsize=8)
    ax.set_xlim(0.6, 0.95)
    ax.set_xlabel("ROC-AUC (95% bootstrap CI) — LR, office/no-lab")
    ax.set_ylim(len(rows) - 0.4, -0.9)
    ax.legend(fontsize=7, loc="upper left")
    fig.tight_layout()
    fig.savefig(FIG / "r2_auc_across_cohorts.png", dpi=150)
    plt.close(fig)

    # 2) Reliability in NHANES III: raw vs cross-fitted recalibration-in-the-large.
    n3 = r2["cohorts"]["nhanes3"]
    raw = n3["models"][PRIMARY]["reliability"]
    rc = n3["recalibration_in_the_large"][PRIMARY]["metrics"]["reliability"]
    lim = max(max(a for a, _, _ in raw + rc), max(b for _, b, _ in raw + rc)) * 1.05
    fig, ax = plt.subplots(figsize=(5.4, 5))
    ax.plot([a for a, _, _ in raw], [b for _, b, _ in raw], "o-", color=CORAL, ms=4, label="raw (as frozen)")
    ax.plot([a for a, _, _ in rc], [b for _, b, _ in rc], "o-", color=TEAL, ms=4,
            label="after era recalibration (intercept only, cross-fitted)")
    ax.plot([0, lim], [0, lim], "--", color=MUTED, lw=1, label="perfect")
    ax.set_xlabel("Mean predicted 10-year CVD death risk (decile)")
    ax.set_ylabel("Observed rate")
    ax.set_title("NHANES III calibration — LR office/no-lab", fontsize=10)
    ax.legend(fontsize=7)
    fig.tight_layout()
    fig.savefig(FIG / "r2_nhanes3_reliability.png", dpi=150)
    plt.close(fig)

    # 3) Subgroup O/E after era recalibration with the fairness band.
    subs = {k: v for k, v in n3["subgroups_primary"].items() if "o_e_recalibrated" in v}
    fig, ax = plt.subplots(figsize=(6.4, 3.6))
    for i, (k, v) in enumerate(subs.items()):
        ax.plot(v["o_e_recalibrated"], i, "o", color=NAVY if v["events"] >= 20 else MUTED)
        ax.text(v["o_e_recalibrated"] + 0.03, i, f"{v['o_e_recalibrated']:.2f} ({v['events']} events)",
                va="center", fontsize=7)
    ax.axvspan(0.67, 1.5, color=TEAL, alpha=0.12, label="gate G3 band 0.67–1.5")
    ax.axvline(1, color=MUTED, lw=0.8)
    ax.set_yticks(range(len(subs)), list(subs), fontsize=8)
    ax.invert_yaxis()
    ax.set_xlabel("Observed / expected after era recalibration")
    ax.legend(fontsize=7, loc="lower right")
    fig.tight_layout()
    fig.savefig(FIG / "r2_nhanes3_subgroups.png", dpi=150)
    plt.close(fig)
    print("figures written")


if __name__ == "__main__":
    main()
