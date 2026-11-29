"""
Direct unit test suite for all FastAPI route handlers.
Executes synchronously without loopback socket binding, avoiding Windows Sandbox WinError 10013.
"""

import io
import pytest
from app.api.routes.health import health_check
from app.api.routes.model import get_model_info, get_model_metrics, get_model_features
from app.api.routes.analytics import (
    get_dashboard_summary,
    get_churn_distribution,
    get_risk_distribution,
    get_churn_analytics,
    get_customer_segments,
)
from app.api.routes.customers import list_customers, get_customer
from app.api.routes.predict import predict_single, predict_bulk
from app.schemas.prediction import CustomerFeatures
from fastapi import UploadFile


def run_coro(coro):
    try:
        coro.send(None)
    except StopIteration as e:
        return e.value
    raise RuntimeError("Coroutine did not complete synchronously")


def test_health_check_endpoint():
    h = health_check()
    assert h.status == "ok"
    assert h.service == "ChurnIQ API"


def test_model_info_endpoint():
    info = run_coro(get_model_info())
    assert info["algorithm"] == "Random Forest"
    assert info["status"] == "ready"


def test_model_metrics_endpoint():
    metrics = run_coro(get_model_metrics())
    assert "roc_auc" in metrics
    assert metrics["roc_auc"] > 0.8
    assert "confusion_matrix" in metrics


def test_model_features_endpoint():
    features = run_coro(get_model_features())
    assert len(features) > 0
    assert "feature" in features[0]


def test_dashboard_summary_endpoint():
    dash = run_coro(get_dashboard_summary())
    assert dash.total_customers > 0
    assert dash.historical_churn_rate > 0.2


def test_customers_list_endpoint():
    resp = run_coro(list_customers(page=1, page_size=10))
    assert resp.total > 0
    assert len(resp.items) == 10


def test_customer_detail_endpoint():
    resp = run_coro(list_customers(page=1, page_size=1))
    first_id = resp.items[0].customerID
    detail = run_coro(get_customer(first_id))
    assert detail.customerID == first_id
    assert "Contract" in detail.billing


def test_predict_single_endpoint():
    payload = CustomerFeatures(
        tenure=2,
        MonthlyCharges=80.0,
        TotalCharges=160.0,
        gender="Male",
        SeniorCitizen="No",
        Partner="No",
        Dependents="No",
        PhoneService="Yes",
        MultipleLines="No",
        InternetService="Fiber optic",
        OnlineSecurity="No",
        OnlineBackup="No",
        DeviceProtection="No",
        TechSupport="No",
        StreamingTV="Yes",
        StreamingMovies="Yes",
        Contract="Month-to-month",
        PaperlessBilling="Yes",
        PaymentMethod="Electronic check",
    )
    result = run_coro(predict_single(payload))
    assert 0.0 <= result["churn_probability"] <= 1.0
    assert result["risk_level"] in ("High", "Medium", "Low")
    assert len(result["top_risk_factors"]) > 0
    assert len(result["retention_recommendations"]) > 0


def test_analytics_endpoints():
    dist = run_coro(get_churn_distribution())
    assert len(dist.data) == 2
    risk_dist = run_coro(get_risk_distribution())
    assert len(risk_dist.data) == 3
    segments = run_coro(get_customer_segments())
    assert len(segments["high_risk_segments"]) > 0
