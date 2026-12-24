"""FastAPI route for ML predictions (single customer & bulk CSV) with Auth integration."""

from __future__ import annotations

import csv
import io
import logging
from datetime import datetime, timezone
from typing import List, Optional

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile, status

from app.core.auth import AuthUser, get_current_user_optional, get_current_user_required
from app.core.config import get_settings
from app.ml.predictor import ALL_FEATURES, ChurnPredictor
from app.schemas.prediction import (
    BulkPredictionResponse,
    BulkPredictionRow,
    CustomerFeatures,
    PredictionResult,
    RiskLevel,
)
from app.services.customer_repo import CustomerRepository

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api", tags=["Predictions"])
settings = get_settings()


@router.post(
    "/predict",
    response_model=PredictionResult,
    summary="Predict churn probability for an individual customer",
)
async def predict_single(
    customer: CustomerFeatures,
    current_user: Optional[AuthUser] = Depends(get_current_user_optional),
):
    predictor = ChurnPredictor.get()
    if not predictor.is_ready:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Prediction model is not loaded. Ensure ML pipeline has generated the artifacts.",
        )

    try:
        features_dict = customer.model_dump(exclude={"customer_id"})
        result = predictor.predict(features_dict)

        # Persist customer & prediction linked to the authenticated user ID (or anonymous)
        user_id = current_user.id if isinstance(current_user, AuthUser) else None
        cid = customer.customer_id or f"PRED-{datetime.now(timezone.utc).strftime('%H%M%S')}"
        repo = CustomerRepository.get()
        repo.upsert_customer(features_dict, customer_id=cid)
        repo.record_prediction(
            {
                "customer_id": cid,
                "customer_features": features_dict,
                "prediction": result,
                "churn_probability": result["churn_probability"],
                "risk_level": result["risk_level"],
                "risk_category": result["risk_level"],
                "prediction_source": "single",
                "model_version": result.get("model_version", "1.0.0"),
            },
            user_id=user_id,
        )
        return result
    except Exception as e:
        logger.exception("Error processing customer prediction")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Inference error: {str(e)}",
        )


@router.post(
    "/predict/bulk",
    response_model=BulkPredictionResponse,
    summary="Batch churn prediction via CSV file upload",
)
async def predict_bulk(
    file: UploadFile = File(...),
    current_user: Optional[AuthUser] = Depends(get_current_user_optional),
):
    if not file.filename or not file.filename.lower().endswith(".csv"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid file format. Upload a valid CSV file.",
        )

    predictor = ChurnPredictor.get()
    if not predictor.is_ready:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Prediction model is not loaded.",
        )

    contents = await file.read()
    max_bytes = settings.max_csv_upload_mb * 1024 * 1024
    if len(contents) > max_bytes:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail=f"Uploaded file exceeds {settings.max_csv_upload_mb}MB limit.",
        )

    try:
        text_stream = io.StringIO(contents.decode("utf-8-sig"))
        reader = csv.DictReader(text_stream)
        records = list(reader)
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Failed to parse CSV file: {str(e)}",
        )

    if not records:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="CSV file contains no data rows.",
        )

    if len(records) > 5000:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Bulk upload maximum limit is 5,000 rows per request.",
        )

    csv_columns = set(records[0].keys())
    missing_cols = [col for col in ALL_FEATURES if col not in csv_columns]
    if missing_cols:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"CSV is missing required feature columns: {', '.join(missing_cols)}",
        )

    cleaned_records = []
    for r in records:
        cleaned = dict(r)
        sc = str(cleaned.get("SeniorCitizen", "No")).strip()
        if sc in ("1", "true", "True", "yes", "Yes"):
            cleaned["SeniorCitizen"] = "Yes"
        elif sc in ("0", "false", "False", "no", "No", ""):
            cleaned["SeniorCitizen"] = "No"
        try:
            cleaned["tenure"] = int(cleaned.get("tenure", 0))
            cleaned["MonthlyCharges"] = float(cleaned.get("MonthlyCharges", 0.0))
            cleaned["TotalCharges"] = float(cleaned.get("TotalCharges", 0.0) or (cleaned["tenure"] * cleaned["MonthlyCharges"]))
        except (ValueError, TypeError):
            cleaned["tenure"] = 0
            cleaned["MonthlyCharges"] = 0.0
            cleaned["TotalCharges"] = 0.0
        cleaned_records.append(cleaned)

    try:
        bulk_results = predictor.predict_bulk(cleaned_records)
    except Exception as e:
        logger.exception("Error executing bulk prediction")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Bulk inference failed: {str(e)}",
        )

    high_count = sum(1 for r in bulk_results if r["risk_level"] == "High")
    med_count = sum(1 for r in bulk_results if r["risk_level"] == "Medium")
    low_count = sum(1 for r in bulk_results if r["risk_level"] == "Low")
    avg_prob = sum(r["churn_probability"] for r in bulk_results) / len(bulk_results)

    # Persist customer records, bulk upload job, and row-level predictions linked to batch ID
    user_id = current_user.id if isinstance(current_user, AuthUser) else None
    repo = CustomerRepository.get()
    repo.upsert_customers_bulk(cleaned_records)
    upload_record = repo.record_bulk_upload(
        {
            "file_name": file.filename,
            "total_records": len(bulk_results),
            "high_risk_count": high_count,
            "medium_risk_count": med_count,
            "low_risk_count": low_count,
            "average_churn_probability": round(avg_prob, 4),
        },
        user_id=user_id,
    )
    batch_id = upload_record.get("supabase_id") or upload_record.get("id")
    repo.record_bulk_predictions(
        bulk_results,
        cleaned_records=cleaned_records,
        user_id=user_id,
        bulk_upload_id=batch_id,
        model_version=predictor.get_info().get("version") or "1.0.0",
    )

    return BulkPredictionResponse(
        bulk_upload_id=str(batch_id) if batch_id else None,
        file_name=file.filename,
        total_records=len(bulk_results),
        high_risk_count=high_count,
        medium_risk_count=med_count,
        low_risk_count=low_count,
        average_churn_probability=round(avg_prob, 4),
        results=[BulkPredictionRow(**r) for r in bulk_results],
    )


@router.get(
    "/bulk-uploads",
    summary="List bulk CSV upload batches for the authenticated user",
)
async def list_bulk_uploads(
    limit: int = 50,
    current_user: Optional[AuthUser] = Depends(get_current_user_optional),
):
    user_id = current_user.id if isinstance(current_user, AuthUser) else None
    limit_val = limit if isinstance(limit, int) else 50
    return CustomerRepository.get().list_bulk_uploads(user_id=user_id, limit=limit_val)


@router.get(
    "/bulk-uploads/{upload_id}",
    summary="Get a bulk upload batch summary and its scored customer rows",
)
async def get_bulk_upload_results(
    upload_id: str,
    current_user: Optional[AuthUser] = Depends(get_current_user_optional),
):
    user_id = current_user.id if isinstance(current_user, AuthUser) else None
    result = CustomerRepository.get().get_bulk_upload_results(upload_id, user_id=user_id)
    if not result:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Bulk upload '{upload_id}' not found.",
        )
    return result
