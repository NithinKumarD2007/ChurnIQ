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
from app.api.routes.customers import (
    list_customers,
    get_customer,
    get_customer_predictions,
    get_prediction_detail,
)
from app.api.routes.predict import (
    predict_single,
    predict_bulk,
    list_bulk_uploads,
    get_bulk_upload_results,
)
from app.core.auth import AuthUser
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
    dash = run_coro(get_dashboard_summary(source="demo"))
    assert dash.source == "demo"
    assert dash.has_actual_labels is True
    assert dash.total_customers > 0
    assert dash.historical_churn_rate > 0.2


def test_customers_list_endpoint():
    resp = run_coro(list_customers(page=1, page_size=10, source="demo"))
    assert resp.source == "demo"
    assert resp.total > 0
    assert len(resp.items) == 10


def test_customer_detail_endpoint():
    resp = run_coro(list_customers(page=1, page_size=1, source="demo"))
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
    dist = run_coro(get_churn_distribution(source="demo"))
    assert len(dist.data) == 2
    risk_dist = run_coro(get_risk_distribution(source="demo"))
    assert len(risk_dist.data) == 3

    dash = run_coro(get_dashboard_summary(source="demo"))
    assert len(dash.monthly_charges_comparison) == 2
    assert len(dash.contract_analysis) == 3
    assert len(dash.tenure_analysis) == 4
    assert len(dash.payment_method_analysis) == 4

    churn_analytics = run_coro(get_churn_analytics(source="demo"))
    assert len(churn_analytics["churn_by_contract"]) == 3
    assert len(churn_analytics["churn_by_tenure_group"]) == 4
    assert len(churn_analytics["churn_by_internet_service"]) == 3

    segments = run_coro(get_customer_segments(group_by="contract", source="demo"))
    assert len(segments["high_risk_segments"]) > 0
    assert len(segments["groups"]) == 3


def test_customer_predictions_and_detail_endpoints():
    resp = run_coro(list_customers(page=1, page_size=1, sort_by="tenure", sort_order="desc", source="demo"))
    cid = resp.items[0].customerID
    payload = CustomerFeatures(
        customer_id=cid,
        tenure=12,
        MonthlyCharges=75.0,
        TotalCharges=900.0,
        gender="Female",
        SeniorCitizen="No",
        Partner="Yes",
        Dependents="No",
        PhoneService="Yes",
        MultipleLines="No",
        InternetService="Fiber optic",
        OnlineSecurity="No",
        OnlineBackup="Yes",
        DeviceProtection="No",
        TechSupport="No",
        StreamingTV="Yes",
        StreamingMovies="No",
        Contract="Month-to-month",
        PaperlessBilling="Yes",
        PaymentMethod="Electronic check",
    )
    run_coro(predict_single(payload))
    preds = run_coro(get_customer_predictions(cid))
    assert len(preds) >= 1
    assert preds[0]["customer_id"] == cid

    detail = run_coro(get_prediction_detail(preds[0]["id"]))
    assert detail["id"] == preds[0]["id"]


def test_bulk_csv_validation_and_prediction():
    from fastapi import HTTPException

    class _MockUpload:
        def __init__(self, filename: str, data: bytes):
            self.filename = filename
            self._data = data

        async def read(self) -> bytes:
            return self._data

    sample_csv = (
        "customerID,gender,SeniorCitizen,Partner,Dependents,tenure,PhoneService,MultipleLines,"
        "InternetService,OnlineSecurity,OnlineBackup,DeviceProtection,TechSupport,StreamingTV,"
        "StreamingMovies,Contract,PaperlessBilling,PaymentMethod,MonthlyCharges,TotalCharges\n"
        "CUST-1001,Female,0,Yes,No,6,Yes,No,Fiber optic,No,No,No,No,Yes,Yes,Month-to-month,Yes,Electronic check,89.10,534.60\n"
        "CUST-1002,Male,1,Yes,Yes,48,Yes,Yes,DSL,Yes,Yes,Yes,Yes,No,No,Two year,No,Bank transfer (automatic),64.50,3096.00\n"
    )
    upload = _MockUpload("sample.csv", sample_csv.encode("utf-8"))
    resp = run_coro(predict_bulk(upload))
    assert resp.total_records == 2
    assert len(resp.results) == 2

    bad_csv = "customerID,gender\nCUST-1,Male\n"
    bad_upload = _MockUpload("bad.csv", bad_csv.encode("utf-8"))
    with pytest.raises(HTTPException) as exc_info:
        run_coro(predict_bulk(bad_upload))
    assert exc_info.value.status_code == 400

    wrong_ext = _MockUpload("notes.txt", b"hello")
    with pytest.raises(HTTPException) as exc_ext:
        run_coro(predict_bulk(wrong_ext))
    assert exc_ext.value.status_code == 400


def test_workspace_batch_mode_and_isolation(monkeypatch):
    from fastapi import HTTPException
    from app.services.customer_repo import CustomerRepository

    class _MockUpload:
        def __init__(self, filename: str, data: bytes):
            self.filename = filename
            self._data = data

        async def read(self) -> bytes:
            return self._data

    repo = CustomerRepository.get()
    # Force offline repository mode so tests are deterministic and don't depend on live DB
    monkeypatch.setattr(repo, "_supabase_headers", lambda prefer="return=minimal": None)
    repo._bulk_uploads.clear()
    repo._batch_rows_cache.clear()

    user_a = AuthUser(id="ws-user-a", email="a@churniq.test")
    user_b = AuthUser(id="ws-user-b", email="b@churniq.test")

    # Empty workspace returns explicit empty source (never demo CSV)
    empty_dash = run_coro(get_dashboard_summary(source="latest", current_user=user_a))
    assert empty_dash.source == "empty"
    assert empty_dash.total_customers == 0

    unlabeled_csv = (
        "customerID,gender,SeniorCitizen,Partner,Dependents,tenure,PhoneService,MultipleLines,"
        "InternetService,OnlineSecurity,OnlineBackup,DeviceProtection,TechSupport,StreamingTV,"
        "StreamingMovies,Contract,PaperlessBilling,PaymentMethod,MonthlyCharges,TotalCharges\n"
        "WS-1,Female,0,Yes,No,2,Yes,No,Fiber optic,No,No,No,No,Yes,Yes,Month-to-month,Yes,Electronic check,90.00,180.00\n"
        "WS-2,Male,0,Yes,Yes,60,Yes,Yes,DSL,Yes,Yes,Yes,Yes,No,No,Two year,No,Bank transfer (automatic),55.00,3300.00\n"
    )
    resp = run_coro(predict_bulk(_MockUpload("ws_batch.csv", unlabeled_csv.encode("utf-8")), current_user=user_a))
    assert resp.bulk_upload_id is not None
    assert resp.file_name == "ws_batch.csv"

    # Batch list & results work for owner and isolate other users
    batches_a = run_coro(list_bulk_uploads(current_user=user_a))
    assert len(batches_a) == 1
    assert batches_a[0]["id"] == resp.bulk_upload_id
    assert len(run_coro(list_bulk_uploads(current_user=user_b))) == 0

    batch_detail = run_coro(get_bulk_upload_results(resp.bulk_upload_id, current_user=user_a))
    assert len(batch_detail["results"]) == 2
    with pytest.raises(HTTPException) as exc_iso:
        run_coro(get_bulk_upload_results(resp.bulk_upload_id, current_user=user_b))
    assert exc_iso.value.status_code == 404

    # Latest workspace dashboard reflects unlabeled batch using predicted churn rate
    live_dash = run_coro(get_dashboard_summary(source="latest", current_user=user_a))
    assert live_dash.source == "batch"
    assert live_dash.total_customers == 2
    assert live_dash.has_actual_labels is False
    assert live_dash.historical_churn_rate is None
    assert live_dash.predicted_churn_rate is not None

    live_customers = run_coro(list_customers(page=1, page_size=10, source="latest", current_user=user_a))
    assert live_customers.total == 2
    assert live_customers.source == "batch"
