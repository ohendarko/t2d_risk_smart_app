"""HTTP API for the acute-care risk model.

Runs locally with uvicorn and on AWS Lambda through the Mangum adapter.
Deliberately imports nothing from acr.train, so the container needs only the api extras.
"""

import json
import os
from functools import lru_cache
from importlib.resources import files
from pathlib import Path
from typing import Literal

import joblib
import pandas as pd
from fastapi import FastAPI
from fastapi.responses import HTMLResponse
from mangum import Mangum
from pydantic import BaseModel, ConfigDict, Field

MODEL_PATH = Path(os.environ.get("MODEL_PATH", "artifacts/model.joblib"))
METRICS_PATH = Path(os.environ.get("METRICS_PATH", "reports/metrics.json"))
CALCULATOR_PAGE = files("acr.api").joinpath("static/index.html").read_text(encoding="utf-8")


class PatientFeatures(BaseModel):
    """Features known at the end of the diagnosis day. Labs may be null (not measured)."""

    model_config = ConfigDict(extra="forbid")

    age_at_index: int = Field(ge=18, le=120)
    gender: Literal["M", "F"]
    prior_ambulatory_2y: int = Field(ge=0)
    prior_emergency_2y: int = Field(ge=0)
    prior_inpatient_2y: int = Field(ge=0)
    prior_urgentcare_2y: int = Field(ge=0)
    prior_prediabetes: int = Field(ge=0, le=1)
    active_conditions_at_index: int = Field(ge=0)
    active_medications_at_index: int = Field(ge=0)
    hba1c_latest: float | None = Field(default=None, ge=3, le=20)
    bmi_latest: float | None = Field(default=None, ge=10, le=90)
    sbp_latest: float | None = Field(default=None, ge=60, le=260)
    egfr_latest: float | None = Field(default=None, ge=0, le=250)


class Prediction(BaseModel):
    risk: float
    model_version: str
    note: str = "Synthetic-data demonstration. Not for clinical use."


@lru_cache
def load_bundle() -> dict:
    """Load the model once per container and reuse it for every request."""
    return joblib.load(MODEL_PATH)


app = FastAPI(title="Acute-care risk after type 2 diabetes diagnosis", version="0.1.0")


@app.get("/", include_in_schema=False, response_class=HTMLResponse)
def calculator() -> str:
    return CALCULATOR_PAGE


@app.get("/health")
def health() -> dict:
    return {"status": "ok"}


@app.get("/model-info")
def model_info() -> dict:
    metrics = json.loads(METRICS_PATH.read_text(encoding="utf-8"))
    return {
        "model_version": metrics["model_version"],
        "chosen_model": metrics["chosen_model"],
        "data_hash": metrics["data"]["data_hash"],
        "holdout": metrics["holdout"],
    }


@app.post("/predict", response_model=Prediction)
def predict(features: PatientFeatures) -> Prediction:
    bundle = load_bundle()
    row = pd.DataFrame([features.model_dump()], columns=bundle["features"])
    numeric = [c for c in row.columns if c != "gender"]
    row[numeric] = row[numeric].astype(float)
    risk = float(bundle["pipeline"].predict_proba(row)[0, 1])
    return Prediction(risk=round(risk, 4), model_version=bundle["model_version"])


handler = Mangum(app)
