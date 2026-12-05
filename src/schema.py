"""Schema definition and encoding harmonization.

The training data (current Cleveland CSV) uses **recoded** categorical encodings
(the "Kaggle" style): cp in 0-3, slope in 0-2, thal in 0-3. The *original* UCI
files (Hungarian / VA / Switzerland / raw Cleveland) use the historical
encodings: cp in 1-4, slope in 1-3, thal in {3, 6, 7}.

Before any external-cohort validation (Phase 1), every source must be mapped
into the **canonical** (training) encoding. This module declares that canonical
schema and the documented translation maps. It is **not** wired into the active
pipeline yet — the current dataset is already canonical — it exists so the
harmonization is explicit and reviewable before Phase 1.
"""
from __future__ import annotations

import pandas as pd

# Canonical encoding == the encoding of the current training CSV.
CANONICAL_NUMERIC = ["age", "trestbps", "chol", "thalach", "oldpeak"]
CANONICAL_CATEGORICAL = ["sex", "cp", "fbs", "restecg", "exang", "slope", "ca", "thal"]

# Translation: ORIGINAL UCI value -> CANONICAL (training) value.
#
# CORRECTED 2026-12 (see docs/evolution/CORRECTION_2026-12.md). The Kaggle
# recoding is NOT a "-1" shift. Verified two independent ways:
#   1. record-level reconciliation of all 303 rows against the original UCI
#      processed.cleveland.data (docs/evolution/provenance.json), and
#   2. category counts + disease-rate signatures (docs/audit/experiments/).
# Meanings in the canonical (training) encoding:
#   cp      0=asymptomatic 1=atypical angina 2=non-anginal pain 3=typical angina
#   slope   0=downsloping  1=flat            2=upsloping
#   restecg 0=LV hypertrophy 1=normal        2=ST-T wave abnormality
#   thal    0=missing (Kaggle artefact) 1=fixed defect 2=normal 3=reversible defect
# (`thal` is the thallium stress-test result, not thalassemia.)
# The previous "-1 shift" table mis-mapped cp, slope and thal and left restecg
# untranslated, which invalidated the first external-validation run.
UCI_TO_CANONICAL = {
    "cp": {1: 3, 2: 1, 3: 2, 4: 0},
    "slope": {1: 2, 2: 1, 3: 0},
    "restecg": {0: 1, 1: 2, 2: 0},
    "thal": {3: 2, 6: 1, 7: 3},
}

# Human-readable meaning of each canonical code — the single source of truth for
# UI labels and for the semantic tests in tests/test_pipeline.py.
CANONICAL_MEANING = {
    "cp": {0: "asymptomatic", 1: "atypical angina", 2: "non-anginal pain", 3: "typical angina"},
    "slope": {0: "downsloping", 1: "flat", 2: "upsloping"},
    "restecg": {0: "left ventricular hypertrophy", 1: "normal", 2: "ST-T wave abnormality"},
    "thal": {0: "unknown", 1: "fixed defect", 2: "normal", 3: "reversible defect"},
}

ENCODINGS = {
    "canonical": "training encoding (Kaggle recoding; see CANONICAL_MEANING)",
    "uci_original": "historical UCI encoding (cp 1-4, slope 1-3, restecg 0-2, thal 3/6/7)",
}


def harmonize(df: pd.DataFrame, encoding: str) -> pd.DataFrame:
    """Translate a source dataframe into the canonical encoding.

    encoding == 'canonical' -> returned unchanged.
    encoding == 'uci_original' -> cp/slope/thal remapped per UCI_TO_CANONICAL.
    Unknown encodings raise, so a new source can never be silently mis-aligned.
    """
    if encoding == "canonical":
        return df
    if encoding != "uci_original":
        raise ValueError(f"Unknown encoding '{encoding}'. Known: {list(ENCODINGS)}")

    out = df.copy()
    for col, mapping in UCI_TO_CANONICAL.items():
        if col in out.columns:
            out[col] = out[col].map(mapping).astype("Int64")
    return out
