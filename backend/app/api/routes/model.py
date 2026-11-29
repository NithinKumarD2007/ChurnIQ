"""FastAPI routes for model insights, performance metrics, and feature importances."""

from __future__ import annotations

from typing import Any, Dict, List
from fastapi import APIRouter, HTTPException, status
from app.ml.predictor import ChurnPredictor
from app.schemas.prediction import (
    FeatureImportanceItem,
    ModelInfoResponse,
    ModelMetricsResponse,
)

router = APIRouter(prefix="/api/model", tags=["Model Insights"])


@router.get(
    "/info",
    response_model=ModelInfoResponse,
    summary="Model metadata, algorithm, and training dataset parameters",
)
async def get_model_info():
    predictor = ChurnPredictor.get()
    info = predictor.get_info()
    if info.get("status") == "not_ready":
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Model is not loaded or metadata is missing.",
        )
    return info


@router.get(
    "/metrics",
    response_model=ModelMetricsResponse,
    summary="Evaluation metrics on held-out test split (ROC-AUC, Confusion Matrix, Classification Report)",
)
async def get_model_metrics():
    predictor = ChurnPredictor.get()
    metrics = predictor.get_metrics()
    if not metrics:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Model metrics are not available.",
        )
    return metrics


@router.get(
    "/features",
    response_model=List[FeatureImportanceItem],
    summary="Top feature importances from fitted model pipeline",
)
async def get_model_features():
    predictor = ChurnPredictor.get()
    features = predictor.get_features()
    return features
