"""Figures for the CardioLens 2.0 research report, from saved results only.

    python research/cardiolens2/experiments/make_figures.py [--quick]
"""
from __future__ import annotations

import argparse
import json
from pathlib import Path

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt  # noqa: E402
import numpy as np  # noqa: E402

import metrics as M  # noqa: E402

RESULTS = Path(__file__).resolve().parents[1] / "results"
FIG = RESULTS / "figures"
NAVY, TEAL, CORAL, AMBER, MUTED = "#1F2A44", "#2E8F83", "#C2634F", "#C98A3C", "#5B6068"
COLORS = {"logreg": NAVY, "spline_logreg": TEAL, "random_forest": "#8A8F98",
          "xgboost": CORAL, "lightgbm": AMBER, "catboost": "#6B5B95"}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--quick", action="store_true")
    sfx = "_QUICK_NOT_REPORTABLE" if ap.parse_args().quick else ""
    res = json.loads((RESULTS / f"study_a_results{sfx}.json").read_text(encoding="utf-8"))
    preds = np.load(RESULTS / f"study_a_val_predictions{sfx}.npz")
    y = preds["y"]
    FIG.mkdir(parents=True, exist_ok=True)
    tv = res["temporal_validation"]

    # 1) AUC and log loss with CIs, per model and tier (temporal validation, raw).
    fig, axes = plt.subplots(1, 2, figsize=(11, 4.2))
    for ax, key, ci_key, label in ((axes[0], "roc_auc", "roc_auc_ci", "ROC-AUC (higher is better)"),
                                   (axes[1], "log_loss", "log_loss_ci", "Log loss (lower is better)")):
        rows = sorted(tv, key=lambda r: (r["tier"], r["model"]))
        for i, r in enumerate(rows):
            m = r["raw"]
            ax.errorbar(m[key], i, xerr=[[m[key] - m[ci_key][0]], [m[ci_key][1] - m[key]]],
                        fmt="o", color=COLORS[r["model"]], capsize=3)
        ax.set_yticks(range(len(rows)), [f"{r['model']} · {r['tier'].split('_')[0]}" for r in rows], fontsize=8)
        ax.set_xlabel(label)
        ax.grid(axis="x", color="#E2E2DC")
    fig.suptitle("Temporal validation (NHANES 2005–2008): all models, 95% bootstrap CI", fontsize=11)
    fig.tight_layout()
    fig.savefig(FIG / "a_model_comparison.png", dpi=150)
    plt.close(fig)

    # 2) Reliability curves, tier 1, raw probabilities.
    fig, ax = plt.subplots(figsize=(5.6, 5.2))
    lim = 0
    for model, color in COLORS.items():
        p = preds[f"{model}__tier1_labs__raw"]
        pts = M.reliability_curve(y, p)
        xs, ys = [a for a, _, _ in pts], [b for _, b, _ in pts]
        lim = max(lim, max(xs), max(ys))
        ax.plot(xs, ys, "o-", color=color, ms=3, lw=1.2, label=model)
    ax.plot([0, lim * 1.05], [0, lim * 1.05], "--", color=MUTED, lw=1, label="perfect")
    ax.set_xlabel("Mean predicted 10-year CVD death risk (decile)")
    ax.set_ylabel("Observed rate")
    ax.set_title("Calibration, tier 1 (office + labs), temporal validation", fontsize=10)
    ax.legend(fontsize=8)
    fig.tight_layout()
    fig.savefig(FIG / "a_reliability_tier1.png", dpi=150)
    plt.close(fig)

    # 3) Decision curves (net benefit), tier 1 vs tier 0 for logreg, + treat all/none.
    ts = np.linspace(0.01, 0.25, 49)
    fig, ax = plt.subplots(figsize=(6.4, 4.4))
    for key, color, label in ((("logreg", "tier1_labs"), NAVY, "LR · office + labs"),
                              (("logreg", "tier0_office"), TEAL, "LR · office only"),
                              ((res["selection"]["tier1_labs"]["selected"], "tier1_labs"), CORAL,
                               f"{res['selection']['tier1_labs']['selected']} · office + labs (selected)")):
        p = preds[f"{key[0]}__{key[1]}__raw"]
        ax.plot(ts, [M.net_benefit(y, p, t) for t in ts], color=color, lw=1.6, label=label)
    ax.plot(ts, [M.net_benefit(y, np.ones_like(y, float), t) for t in ts], color=MUTED, lw=1, ls="--",
            label="treat all")
    ax.axhline(0, color="black", lw=0.8, label="treat none")
    ax.set_ylim(-0.005, max(0.03, y.mean() * 1.1))
    ax.set_xlabel("Threshold probability")
    ax.set_ylabel("Net benefit")
    ax.set_title("Decision curve (illustrative, not clinical)", fontsize=10)
    ax.legend(fontsize=8)
    fig.tight_layout()
    fig.savefig(FIG / "a_decision_curve.png", dpi=150)
    plt.close(fig)

    # 4) Imbalance: balanced class weights vs default — calibration damage.
    fig, ax = plt.subplots(figsize=(5.6, 4))
    for name, key, color in (("LR default", "logreg__tier1_labs__raw", NAVY),
                             ("LR balanced", "logreg_balanced__tier1_labs__raw", CORAL),
                             ("LightGBM default", "lightgbm__tier1_labs__raw", AMBER),
                             ("LightGBM balanced", "lightgbm_balanced__tier1_labs__raw", "#7A3E2E")):
        p = preds[key]
        pts = M.reliability_curve(y, p)
        ax.plot([max(a, 1e-3) for a, _, _ in pts], [max(b, 1e-3) for _, b, _ in pts], "o-", ms=3,
                color=color, label=name)
    ax.plot([1e-3, 1], [1e-3, 1], "--", color=MUTED, lw=1, label="perfect calibration")
    ax.set_xscale("log")
    ax.set_yscale("log")
    ax.set_xlabel("Mean predicted risk per decile (log)")
    ax.set_ylabel("Observed rate (log; zero shown at 0.001)")
    ax.set_title("'Balancing' classes inflates predicted risk", fontsize=10)
    ax.legend(fontsize=8)
    fig.tight_layout()
    fig.savefig(FIG / "a_imbalance_calibration.png", dpi=150)
    plt.close(fig)
    print("figures written to", FIG)


if __name__ == "__main__":
    main()
