"""FastAPI service — educational heart-disease *risk-score* API.

Endpoints:
  GET  /health      → liveness + whether a trained model is present
  GET  /ready       → readiness: model loaded and a reference record scores
  GET  /model-info  → model name, features, default threshold, disclaimers
  POST /predict     → model score + band for one patient record (NOT a diagnosis)

Protection (api/protection.py): body-size cap, per-client rate limit on
/predict, security headers. Inputs are never stored or logged.

Run locally:  uvicorn api.main:app --reload
Interactive docs:  http://127.0.0.1:8000/docs
"""
from __future__ import annotations

import os
from urllib.parse import urlsplit
import sys
from pathlib import Path

from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from pydantic import BaseModel, ConfigDict, Field

sys.path.append(str(Path(__file__).resolve().parents[1]))
from src import config                       # noqa: E402
from src.predict import load_model, predict_one, score_band  # noqa: E402
from src.patient_report import explain_prediction  # noqa: E402
from src._shared import get_selected_threshold   # noqa: E402
from src.patient_report import _baseline          # noqa: E402
from api.protection import ProtectionMiddleware   # noqa: E402

DISCLAIMER = (
    "Educational model score only — not a diagnosis, not medical advice, and not "
    "a medical device. No clinical validation."
)

@asynccontextmanager
async def lifespan(_app: FastAPI):
    # Warm the model and explanation baseline once, before serving traffic, so the
    # first request is not slow and concurrent first requests cannot race a load.
    if config.MODEL_PATH.exists():
        load_model()
        _baseline()
    yield


app = FastAPI(
    lifespan=lifespan,
    title="Heart Disease Risk-Score API (educational)",
    description=("Returns a **model score** (estimated probability) for heart-disease "
                 "presence from clinical features. Educational/research use only — "
                 "**not** a diagnostic tool."),
    version="0.5.0",
)

# CORS — allow only the configured front-end origin(s) (no wildcard in committed code).
# Override in deployment with the FRONTEND_ORIGIN env var; several origins may be
# given comma-separated (e.g. the Vercel and GitHub Pages hosts of the same site).
FRONTEND_ORIGIN = os.environ.get("FRONTEND_ORIGIN", "http://localhost:3000")
def _origin(entry: str) -> str:
    """Reduce 'https://host/some/path/' to the browser Origin form 'https://host'."""
    parts = urlsplit(entry.strip())
    return f"{parts.scheme}://{parts.netloc}" if parts.scheme and parts.netloc else entry.strip().rstrip("/")


FRONTEND_ORIGINS = [_origin(o) for o in FRONTEND_ORIGIN.split(",") if o.strip()]
# Added first so it sits INSIDE CORS: a 429/413 still carries CORS headers and the
# browser can show the real reason instead of a generic network error.
app.add_middleware(ProtectionMiddleware)
app.add_middleware(
    CORSMiddleware,
    allow_origins=FRONTEND_ORIGINS,
    allow_credentials=False,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["Content-Type"],
    expose_headers=["Retry-After"],
)


@app.exception_handler(RequestValidationError)
async def _validation_error(_request: Request, exc: RequestValidationError) -> JSONResponse:
    """422 without echoing the submitted values back (FastAPI's default does)."""
    errors = [{"field": ".".join(str(p) for p in e.get("loc", ()) if p != "body"),
               "message": e.get("msg", "invalid value")} for e in exc.errors()]
    return JSONResponse(status_code=422, content={"detail": errors})


class PatientFeatures(BaseModel):
    """One patient record. Values follow the Cleveland (recoded) encoding;
    see src/schema.py CANONICAL_MEANING for what each category code means."""
    model_config = ConfigDict(extra="forbid")
    age: float = Field(..., ge=18, le=110, examples=[62])
    sex: int = Field(..., ge=0, le=1, description="1=male, 0=female", examples=[1])
    cp: int = Field(..., ge=0, le=3, description="chest pain type", examples=[0])
    trestbps: float = Field(..., ge=80, le=220, description="resting BP (mmHg)", examples=[140])
    chol: float = Field(..., ge=100, le=600, description="cholesterol (mg/dl)", examples=[268])
    fbs: int = Field(..., ge=0, le=1, description="fasting blood sugar > 120", examples=[0])
    restecg: int = Field(..., ge=0, le=2, examples=[0])
    thalach: float = Field(..., ge=60, le=220, description="max heart rate", examples=[130])
    exang: int = Field(..., ge=0, le=1, description="exercise-induced angina", examples=[1])
    oldpeak: float = Field(..., ge=0, le=7, description="ST depression", examples=[3.6])
    slope: int = Field(..., ge=0, le=2, examples=[0])
    ca: int = Field(..., ge=0, le=4, description="major vessels colored", examples=[2])
    thal: int = Field(..., ge=0, le=3, examples=[3])


class ExplanationFactor(BaseModel):
    """One within-model factor. `direction` is how this input moved the model
    score relative to a cohort baseline — 'up' or 'down'. Model-based and
    **not causal**: it never claims a feature caused heart disease."""
    feature: str
    direction: str
    magnitude: float


class PredictionResponse(BaseModel):
    model_score: float
    score_band: str
    default_threshold: float
    above_default_threshold: bool
    selected_threshold: float | None
    model: str
    disclaimer: str
    # Additive (v0.4.0): model-based explanation. Each factor "pushed the score
    # up/down" within this model; not causal, not medical advice.
    top_positive_factors: list[ExplanationFactor] = []
    top_negative_factors: list[ExplanationFactor] = []


@app.get("/health")
def health() -> dict:
    return {"status": "ok", "model_loaded": config.MODEL_PATH.exists()}


@app.get("/ready")
def ready() -> JSONResponse:
    """Readiness: the model loads AND scores a reference record to a valid probability."""
    from src.predict import EXAMPLE
    try:
        score = predict_one(EXAMPLE)["model_score"]
        ok = 0.0 <= score <= 1.0
    except Exception:  # noqa: BLE001 — any failure means "not ready"
        ok = False
    return JSONResponse(status_code=200 if ok else 503,
                        content={"status": "ready" if ok else "not_ready"})


@app.get("/model-info")
def model_info() -> dict:
    if not config.MODEL_PATH.exists():
        return {"model_loaded": False, "message": "No trained model. Run `python -m src.train`."}
    bundle = load_model()
    return {
        "model_loaded": True,
        "model": bundle["best_name"],
        "features": config.FEATURES,
        "default_threshold": config.DEFAULT_THRESHOLD,
        "selected_threshold": get_selected_threshold(),
        "output": "model_score / model-estimated probability on research data",
        "disclaimer": DISCLAIMER,
    }


def _factors(items: list[dict], direction: str) -> list[ExplanationFactor]:
    """Map the existing explanation output to {feature, direction, magnitude}.
    Reuses src.patient_report.explain_prediction — no new explanation math."""
    return [
        ExplanationFactor(
            feature=x["label"],
            direction=direction,
            magnitude=round(abs(x["contribution"]), 4),
        )
        for x in items
    ]


@app.post("/predict", response_model=PredictionResponse)
def predict(features: PatientFeatures) -> PredictionResponse:
    record = features.model_dump()
    # One batched model call: explain_prediction scores the record itself (row 0)
    # plus its 13 perturbations, so calling predict_one as well would score the
    # same record twice. The score is identical to predict_one's (same model,
    # same row, same 4-dp rounding) — asserted in tests/test_pipeline.py.
    exp = explain_prediction(record)
    score = exp["model_score"]
    return PredictionResponse(
        model_score=score,
        score_band=score_band(score),
        default_threshold=config.DEFAULT_THRESHOLD,
        above_default_threshold=bool(score >= config.DEFAULT_THRESHOLD),
        selected_threshold=get_selected_threshold(),
        model=load_model()["best_name"],
        disclaimer=DISCLAIMER,
        top_positive_factors=_factors(exp["top_positive_factors"], "up"),
        top_negative_factors=_factors(exp["top_negative_factors"], "down"),
    )
