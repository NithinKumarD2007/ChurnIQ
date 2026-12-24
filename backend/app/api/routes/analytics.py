"""FastAPI routes for dashboard KPIs and aggregated churn analytics (Batch / Workspace mode)."""

from __future__ import annotations

from typing import Optional
from fastapi import APIRouter, Depends, Query
from app.core.auth import AuthUser, get_current_user_optional
from app.ml.predictor import ChurnPredictor
from app.schemas.prediction import (
    AnalyticsDistributionResponse,
    DashboardSummaryResponse,
    DistributionItem,
)
from app.services.customer_repo import CustomerRepository

router = APIRouter(prefix="/api", tags=["Analytics & Dashboard"])


@router.get(
    "/dashboard/summary",
    response_model=DashboardSummaryResponse,
    summary="Dashboard top KPI metrics for active workspace source",
)
async def get_dashboard_summary(
    source: str = Query("latest", description="Workspace source: latest, batch, all, or demo"),
    upload_id: Optional[str] = Query(None, description="Specific bulk upload ID when source=batch"),
    current_user: Optional[AuthUser] = Depends(get_current_user_optional),
):
    repo = CustomerRepository.get()
    user_id = current_user.id if isinstance(current_user, AuthUser) else None
    source_val = source if isinstance(source, str) else "latest"
    upload_id_val = upload_id if isinstance(upload_id, str) else None

    df, resolved_source, resolved_upload_id = repo.resolve_workspace_df(
        source=source_val, upload_id=upload_id_val, user_id=user_id
    )
    total_customers = len(df) if df is not None else 0

    if total_customers == 0:
        return DashboardSummaryResponse(
            total_customers=0,
            predicted_high_risk=0,
            predicted_medium_risk=0,
            predicted_low_risk=0,
            historical_churn_rate=None,
            predicted_churn_rate=None,
            has_actual_labels=False,
            source=resolved_source,
            upload_id=resolved_upload_id,
            total_predictions_performed=0,
            monthly_charges_comparison=[],
            contract_analysis=[],
            tenure_analysis=[],
            payment_method_analysis=[],
        )

    dash_charts = repo.get_dashboard_analytics(df)
    has_actual = dash_charts["has_actual_labels"]

    historical_rate: Optional[float] = None
    if has_actual and "Churn" in df.columns:
        valid = df["Churn"].dropna()
        valid = valid[valid.isin(["Yes", "No"])]
        if len(valid) > 0:
            historical_rate = round(float((valid == "Yes").mean()), 4)

    predicted_rate: Optional[float] = None
    if "churn_prediction" in df.columns:
        valid_pred = df["churn_prediction"].dropna()
        if len(valid_pred) > 0:
            predicted_rate = round(float(valid_pred.astype(bool).mean()), 4)

    if resolved_source == "demo":
        cm = ChurnPredictor.get().get_metrics().get("confusion_matrix", {})
        high_risk = cm.get("tp", 0) + cm.get("fp", 0)
        low_risk = cm.get("tn", 0) + cm.get("fn", 0)
        med_risk = max(0, total_customers - (high_risk + low_risk))
        total_preds = len(repo.get_prediction_history(user_id=user_id, limit=None))
        total_batches = 0
        raw_total = total_customers
    elif resolved_source == "all":
        uploads = repo.list_bulk_uploads(user_id=user_id, limit=100)
        total_batches = len(uploads)
        raw_total = sum(int(u.get("total_records") or 0) for u in uploads)
        high_risk = int((df["risk_level"] == "High").sum()) if "risk_level" in df.columns else 0
        med_risk = int((df["risk_level"] == "Medium").sum()) if "risk_level" in df.columns else 0
        low_risk = int((df["risk_level"] == "Low").sum()) if "risk_level" in df.columns else 0
        total_preds = int(df["risk_level"].notna().sum()) if "risk_level" in df.columns else 0
    else:
        total_batches = 1 if resolved_upload_id else 0
        raw_total = total_customers
        if "risk_level" in df.columns and df["risk_level"].notna().any():
            high_risk = int((df["risk_level"] == "High").sum())
            med_risk = int((df["risk_level"] == "Medium").sum())
            low_risk = int((df["risk_level"] == "Low").sum())
            total_preds = int(df["risk_level"].notna().sum())
        else:
            high_risk = med_risk = low_risk = 0
            total_preds = 0

    return DashboardSummaryResponse(
        total_customers=total_customers,
        predicted_high_risk=high_risk,
        predicted_medium_risk=med_risk,
        predicted_low_risk=low_risk,
        historical_churn_rate=historical_rate,
        predicted_churn_rate=predicted_rate,
        has_actual_labels=has_actual,
        source=resolved_source,
        upload_id=resolved_upload_id,
        sample_size=total_customers,
        is_small_sample=0 < total_customers < 100,
        total_batches=total_batches,
        raw_total_count=raw_total,
        total_predictions_performed=total_preds,
        monthly_charges_comparison=dash_charts["monthly_charges_comparison"],
        contract_analysis=dash_charts["contract_analysis"],
        tenure_analysis=dash_charts["tenure_analysis"],
        payment_method_analysis=dash_charts["payment_method_analysis"],
    )


@router.get(
    "/dashboard/churn-distribution",
    response_model=AnalyticsDistributionResponse,
    summary="Historical or predicted churn vs retained distribution",
)
async def get_churn_distribution(
    source: str = Query("latest", description="Workspace source: latest, batch, all, or demo"),
    upload_id: Optional[str] = Query(None, description="Specific bulk upload ID when source=batch"),
    current_user: Optional[AuthUser] = Depends(get_current_user_optional),
):
    repo = CustomerRepository.get()
    user_id = current_user.id if isinstance(current_user, AuthUser) else None
    source_val = source if isinstance(source, str) else "latest"
    upload_id_val = upload_id if isinstance(upload_id, str) else None

    df, resolved_source, _ = repo.resolve_workspace_df(
        source=source_val, upload_id=upload_id_val, user_id=user_id
    )
    if df is None or len(df) == 0:
        return AnalyticsDistributionResponse(
            title="Churn Distribution",
            source=resolved_source,
            has_actual_labels=False,
            data=[],
        )

    work, is_actual = repo._with_effective_churn(df)
    valid = work["_effective_churn"].dropna()
    total = len(valid) or 1
    churn_count = int((valid == "Yes").sum())
    retained_count = int((valid == "No").sum())
    churn_pct = round((churn_count / total) * 100, 1)
    retained_pct = round((retained_count / total) * 100, 1)

    return AnalyticsDistributionResponse(
        title="Historical Churn Distribution" if is_actual else "Predicted Churn Distribution",
        source=resolved_source,
        has_actual_labels=is_actual,
        data=[
            DistributionItem(
                name="Retained" if is_actual else "Predicted Retained",
                value=retained_count,
                percentage=retained_pct,
                color="#269B70",
            ),
            DistributionItem(
                name="Churned" if is_actual else "Predicted Churn",
                value=churn_count,
                percentage=churn_pct,
                color="#DC5555",
            ),
        ],
    )


@router.get(
    "/dashboard/risk-distribution",
    response_model=AnalyticsDistributionResponse,
    summary="Predicted risk tier distribution for active workspace source",
)
async def get_risk_distribution(
    source: str = Query("latest", description="Workspace source: latest, batch, all, or demo"),
    upload_id: Optional[str] = Query(None, description="Specific bulk upload ID when source=batch"),
    current_user: Optional[AuthUser] = Depends(get_current_user_optional),
):
    repo = CustomerRepository.get()
    user_id = current_user.id if isinstance(current_user, AuthUser) else None
    source_val = source if isinstance(source, str) else "latest"
    upload_id_val = upload_id if isinstance(upload_id, str) else None

    df, resolved_source, _ = repo.resolve_workspace_df(
        source=source_val, upload_id=upload_id_val, user_id=user_id
    )
    if df is None or len(df) == 0:
        return AnalyticsDistributionResponse(
            title="Predicted Churn Risk Tiers",
            source=resolved_source,
            has_actual_labels=False,
            data=[],
        )

    if "risk_level" in df.columns and df["risk_level"].notna().any():
        high = int((df["risk_level"] == "High").sum())
        medium = int((df["risk_level"] == "Medium").sum())
        low = int((df["risk_level"] == "Low").sum())
        title = "Live Predicted Churn Risk Tiers"
    elif resolved_source == "demo":
        cm = ChurnPredictor.get().get_metrics().get("confusion_matrix", {})
        high = cm.get("tp", 297)
        medium = cm.get("fp", 269)
        low = cm.get("tn", 766) + cm.get("fn", 77)
        title = "Predicted Churn Risk Tiers (Model Baseline)"
    else:
        return AnalyticsDistributionResponse(
            title="Predicted Churn Risk Tiers",
            source=resolved_source,
            has_actual_labels=False,
            data=[],
        )

    total = high + medium + low or 1
    return AnalyticsDistributionResponse(
        title=title,
        source=resolved_source,
        has_actual_labels=False,
        data=[
            DistributionItem(name="High Risk", value=high, percentage=round((high / total) * 100, 1), color="#DC5555"),
            DistributionItem(name="Medium Risk", value=medium, percentage=round((medium / total) * 100, 1), color="#D99A35"),
            DistributionItem(name="Low Risk", value=low, percentage=round((low / total) * 100, 1), color="#269B70"),
        ],
    )


@router.get(
    "/analytics/churn",
    summary="Churn rate segmented by key business drivers",
)
async def get_churn_analytics(
    source: str = Query("latest", description="Workspace source: latest, batch, all, or demo"),
    upload_id: Optional[str] = Query(None, description="Specific bulk upload ID when source=batch"),
    current_user: Optional[AuthUser] = Depends(get_current_user_optional),
):
    user_id = current_user.id if isinstance(current_user, AuthUser) else None
    source_val = source if isinstance(source, str) else "latest"
    upload_id_val = upload_id if isinstance(upload_id, str) else None
    return CustomerRepository.get().get_churn_analytics(
        source=source_val, upload_id=upload_id_val, user_id=user_id
    )


@router.get(
    "/analytics/segments",
    summary="High-risk and low-risk customer segment definitions",
)
async def get_customer_segments(
    group_by: str = Query("contract", description="Grouping attribute (contract, tenure, internet_service, payment_method)"),
    source: str = Query("latest", description="Workspace source: latest, batch, all, or demo"),
    upload_id: Optional[str] = Query(None, description="Specific bulk upload ID when source=batch"),
    current_user: Optional[AuthUser] = Depends(get_current_user_optional),
):
    user_id = current_user.id if isinstance(current_user, AuthUser) else None
    group_val = group_by if isinstance(group_by, str) else "contract"
    source_val = source if isinstance(source, str) else "latest"
    upload_id_val = upload_id if isinstance(upload_id, str) else None
    return CustomerRepository.get().get_customer_segments(
        group_by=group_val, source=source_val, upload_id=upload_id_val, user_id=user_id
    )
