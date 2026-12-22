"""FastAPI routes for dashboard KPIs and aggregated churn analytics."""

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
    summary="Dashboard top KPI metrics (live predictions when available)",
)
async def get_dashboard_summary(
    current_user: Optional[AuthUser] = Depends(get_current_user_optional),
):
    repo = CustomerRepository.get()
    predictor = ChurnPredictor.get()
    metrics = predictor.get_metrics()
    cm = metrics.get("confusion_matrix", {})

    total_customers = repo.total_count
    user_id = current_user.id if isinstance(current_user, AuthUser) else None
    live_preds = repo.get_prediction_history(user_id=user_id, limit=500)

    if live_preds:
        high_risk_est = sum(1 for p in live_preds if (p.get("risk_level") or p.get("risk_category")) == "High")
        med_risk_est = sum(1 for p in live_preds if (p.get("risk_level") or p.get("risk_category")) == "Medium")
        low_risk_est = sum(1 for p in live_preds if (p.get("risk_level") or p.get("risk_category")) == "Low")
        total_preds = len(live_preds)
    else:
        # Baseline fallback when no live predictions have been run yet
        high_risk_est = cm.get("tp", 0) + cm.get("fp", 0)
        low_risk_est = cm.get("tn", 0) + cm.get("fn", 0)
        med_risk_est = max(0, total_customers - (high_risk_est + low_risk_est))
        total_preds = repo.total_predictions_count()

    dash_charts = repo.get_dashboard_analytics()
    return DashboardSummaryResponse(
        total_customers=total_customers,
        predicted_high_risk=high_risk_est,
        predicted_medium_risk=med_risk_est,
        predicted_low_risk=low_risk_est,
        historical_churn_rate=repo.historical_churn_rate,
        total_predictions_performed=total_preds,
        monthly_charges_comparison=dash_charts["monthly_charges_comparison"],
        contract_analysis=dash_charts["contract_analysis"],
        tenure_analysis=dash_charts["tenure_analysis"],
        payment_method_analysis=dash_charts["payment_method_analysis"],
    )


@router.get(
    "/dashboard/churn-distribution",
    response_model=AnalyticsDistributionResponse,
    summary="Historical churn vs retained distribution",
)
async def get_churn_distribution():
    repo = CustomerRepository.get()
    churn_rate = repo.historical_churn_rate
    total = repo.total_count
    churn_count = int(total * churn_rate)
    retained_count = total - churn_count

    return AnalyticsDistributionResponse(
        title="Historical Churn Distribution",
        data=[
            DistributionItem(name="Retained", value=retained_count, percentage=round((1 - churn_rate) * 100, 1), color="#269B70"),
            DistributionItem(name="Churned", value=churn_count, percentage=round(churn_rate * 100, 1), color="#DC5555"),
        ],
    )


@router.get(
    "/dashboard/risk-distribution",
    response_model=AnalyticsDistributionResponse,
    summary="Predicted risk tier distribution (live predictions when available)",
)
async def get_risk_distribution(
    current_user: Optional[AuthUser] = Depends(get_current_user_optional),
):
    repo = CustomerRepository.get()
    user_id = current_user.id if isinstance(current_user, AuthUser) else None
    live_preds = repo.get_prediction_history(user_id=user_id, limit=500)

    if live_preds:
        high = sum(1 for p in live_preds if (p.get("risk_level") or p.get("risk_category")) == "High")
        medium = sum(1 for p in live_preds if (p.get("risk_level") or p.get("risk_category")) == "Medium")
        low = sum(1 for p in live_preds if (p.get("risk_level") or p.get("risk_category")) == "Low")
        title = "Live Predicted Churn Risk Tiers"
    else:
        predictor = ChurnPredictor.get()
        cm = predictor.get_metrics().get("confusion_matrix", {})
        high = cm.get("tp", 297)
        medium = cm.get("fp", 269)
        low = cm.get("tn", 766) + cm.get("fn", 77)
        title = "Predicted Churn Risk Tiers (Model Baseline)"

    total = high + medium + low or 1

    return AnalyticsDistributionResponse(
        title=title,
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
async def get_churn_analytics():
    return CustomerRepository.get().get_churn_analytics()


@router.get(
    "/analytics/segments",
    summary="High-risk and low-risk customer segment definitions",
)
async def get_customer_segments(
    group_by: str = Query("contract", description="Grouping attribute (contract, tenure, internet_service, payment_method)"),
):
    group_val = group_by if isinstance(group_by, str) else "contract"
    return CustomerRepository.get().get_customer_segments(group_by=group_val)
