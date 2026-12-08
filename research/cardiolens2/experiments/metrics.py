"""Evaluation metrics shared by every CardioLens 2.0 experiment (PROTOCOL.md §4).

Every function takes plain arrays (y in {0,1}, p in (0,1)) and returns floats, so
results are reproducible and testable without any model object.
"""
from __future__ import annotations

import numpy as np
from sklearn.metrics import average_precision_score, brier_score_loss, log_loss, roc_auc_score

EPS = 1e-6


def _logit(p):
    p = np.clip(p, EPS, 1 - EPS)
    return np.log(p / (1 - p))


def _fit_logistic(x, y, offset=None, slope=True, iters=50):
    """Tiny Newton-Raphson logistic fit: y ~ a + b*x (+offset). Returns (a, b)."""
    off = np.zeros_like(x) if offset is None else offset
    X = np.column_stack([np.ones_like(x), x]) if slope else np.ones((len(x), 1))
    beta = np.zeros(X.shape[1])
    for _ in range(iters):
        eta = X @ beta + off
        mu = 1 / (1 + np.exp(-eta))
        w = np.clip(mu * (1 - mu), 1e-9, None)
        grad = X.T @ (y - mu)
        hess = X.T @ (X * w[:, None])
        step = np.linalg.solve(hess + 1e-9 * np.eye(len(beta)), grad)
        beta += step
        if np.max(np.abs(step)) < 1e-8:
            break
    return (beta[0], beta[1]) if slope else (beta[0], 1.0)


def calibration_slope(y, p) -> float:
    """Slope of the logistic recalibration y ~ a + b*logit(p). Ideal 1; <1 = over-confident."""
    return float(_fit_logistic(_logit(p), y)[1])


def calibration_intercept(y, p) -> float:
    """Calibration-in-the-large: intercept with logit(p) as offset. Ideal 0."""
    return float(_fit_logistic(np.zeros_like(p), y, offset=_logit(p), slope=False)[0])


def ece(y, p, bins=10) -> float:
    """Expected calibration error over equal-count (quantile) bins."""
    order = np.argsort(p)
    total = 0.0
    for chunk in np.array_split(order, bins):
        if len(chunk):
            total += len(chunk) * abs(y[chunk].mean() - p[chunk].mean())
    return float(total / len(y))


def net_benefit(y, p, t) -> float:
    n = len(y)
    pos = p >= t
    tp = np.sum(pos & (y == 1))
    fp = np.sum(pos & (y == 0))
    return float(tp / n - fp / n * t / (1 - t))


def core(y, p) -> dict:
    """Cheap metrics used inside cross-validation folds."""
    y = np.asarray(y).astype(int)
    p = np.clip(np.asarray(p, float), EPS, 1 - EPS)
    return {
        "log_loss": float(log_loss(y, p, labels=[0, 1])),
        "roc_auc": float(roc_auc_score(y, p)),
        "brier": float(brier_score_loss(y, p)),
        "cal_slope": calibration_slope(y, p),
        "o_e": float(y.mean() / p.mean()),
    }


def full(y, p, prevalence_ref=None, thresholds=(0.05, 0.075, 0.10, 0.20)) -> dict:
    """All PROTOCOL §4 metrics for a final evaluation."""
    y = np.asarray(y).astype(int)
    p = np.clip(np.asarray(p, float), EPS, 1 - EPS)
    ref = y.mean() if prevalence_ref is None else prevalence_ref
    brier_null = float(brier_score_loss(y, np.full_like(p, ref)))
    top = np.argsort(p)[-max(1, len(p) // 10):]
    t075 = p >= 0.075
    out = core(y, p)
    out.update({
        "n": int(len(y)), "events": int(y.sum()), "prevalence": float(y.mean()),
        "pr_auc": float(average_precision_score(y, p)),
        "scaled_brier": float(1 - out["brier"] / brier_null),
        "cal_intercept": calibration_intercept(y, p),
        "ece": ece(y, p),
        "mean_pred": float(p.mean()),
        "max_pred": float(p.max()),
        "share_pred_gt_0_3": float((p > 0.3).mean()),
        "share_pred_gt_0_5": float((p > 0.5).mean()),
        "top_decile_observed": float(y[top].mean()),
        "top_decile_predicted": float(p[top].mean()),
        "sens_at_7_5pct": float((t075 & (y == 1)).sum() / max(1, y.sum())),
        "spec_at_7_5pct": float((~t075 & (y == 0)).sum() / max(1, (y == 0).sum())),
        "accuracy_at_0_5_for_reference_only": float(((p >= 0.5) == y).mean()),
    })
    for t in thresholds:
        out[f"net_benefit_{t}"] = net_benefit(y, p, t)
        out[f"net_benefit_treat_all_{t}"] = net_benefit(y, np.ones_like(p), t)
    return out


def bootstrap_ci(y, p, fn, n=1000, seed=42):
    """Percentile 95% CI of fn(y, p) over bootstrap resamples (skips 1-class draws)."""
    rng = np.random.default_rng(seed)
    y, p = np.asarray(y), np.asarray(p)
    vals = []
    for _ in range(n):
        idx = rng.integers(0, len(y), len(y))
        if y[idx].min() == y[idx].max():
            continue
        vals.append(fn(y[idx], p[idx]))
    return [float(np.percentile(vals, 2.5)), float(np.percentile(vals, 97.5))]


def paired_bootstrap_delta(y, p_a, p_b, fn, n=1000, seed=42):
    """95% CI of fn(y,p_a) - fn(y,p_b) on the same resamples."""
    rng = np.random.default_rng(seed)
    y, p_a, p_b = map(np.asarray, (y, p_a, p_b))
    d = []
    for _ in range(n):
        idx = rng.integers(0, len(y), len(y))
        if y[idx].min() == y[idx].max():
            continue
        d.append(fn(y[idx], p_a[idx]) - fn(y[idx], p_b[idx]))
    return [float(np.percentile(d, 2.5)), float(np.percentile(d, 97.5))]


def reliability_curve(y, p, bins=10):
    order = np.argsort(p)
    pts = []
    for chunk in np.array_split(order, bins):
        pts.append((float(p[chunk].mean()), float(np.asarray(y)[chunk].mean()), int(len(chunk))))
    return pts
