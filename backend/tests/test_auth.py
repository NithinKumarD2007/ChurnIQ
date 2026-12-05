"""
Test suite for Phase 5 Supabase Auth, JWT verification, and user isolation.
Uses standard library base64, json, hmac, hashlib to verify JWT functionality.
"""

import base64
import hashlib
import hmac
import json
import time
import pytest
from app.core.auth import (
    AuthUser,
    _b64url_encode,
    verify_supabase_jwt,
    get_current_user_optional,
    get_current_user_required,
)
from app.services.customer_repo import CustomerRepository
from app.api.routes.predict import predict_single
from app.api.routes.customers import list_predictions, get_my_profile
from app.schemas.prediction import CustomerFeatures


def run_coro(coro):
    try:
        coro.send(None)
    except StopIteration as e:
        return e.value
    raise RuntimeError("Coroutine did not complete")


def create_mock_jwt(payload: dict, secret: str = "test-secret") -> str:
    header = {"alg": "HS256", "typ": "JWT"}
    raw_header = _b64url_encode(json.dumps(header).encode("utf-8"))
    raw_payload = _b64url_encode(json.dumps(payload).encode("utf-8"))
    sig = _b64url_encode(
        hmac.new(
            secret.encode("utf-8"),
            f"{raw_header}.{raw_payload}".encode("utf-8"),
            hashlib.sha256,
        ).digest()
    )
    return f"{raw_header}.{raw_payload}.{sig}"


def test_jwt_verification_and_claims(monkeypatch):
    from app.core import auth as auth_module

    monkeypatch.setattr(auth_module.settings, "supabase_jwt_secret", "test-secret")
    payload = {
        "sub": "usr-12345-test",
        "email": "analyst@churniq.com",
        "role": "authenticated",
        "aud": "authenticated",
        "exp": int(time.time()) + 3600,
        "user_metadata": {"full_name": "Test Analyst"},
    }
    token = create_mock_jwt(payload)

    decoded = verify_supabase_jwt(token)
    assert decoded["sub"] == "usr-12345-test"
    assert decoded["email"] == "analyst@churniq.com"


def test_user_isolated_prediction_history():
    repo = CustomerRepository.get()

    pred_a = repo.record_prediction(
        {"customer_id": "CUST-A", "churn_probability": 0.85, "risk_level": "High"},
        user_id="user-a",
    )
    pred_b = repo.record_prediction(
        {"customer_id": "CUST-B", "churn_probability": 0.15, "risk_level": "Low"},
        user_id="user-b",
    )

    history_a = repo.get_prediction_history(user_id="user-a")
    ids_a = [p["customer_id"] for p in history_a]
    assert "CUST-A" in ids_a
    assert "CUST-B" not in ids_a

    history_b = repo.get_prediction_history(user_id="user-b")
    ids_b = [p["customer_id"] for p in history_b]
    assert "CUST-B" in ids_b
    assert "CUST-A" not in ids_b


def test_bulk_upload_user_isolation():
    repo = CustomerRepository.get()

    repo.record_bulk_upload({"file_name": "batch_user1.csv", "total_records": 10}, user_id="user-1")
    repo.record_bulk_upload({"file_name": "batch_user2.csv", "total_records": 25}, user_id="user-2")

    uploads_1 = repo.list_bulk_uploads(user_id="user-1")
    assert len(uploads_1) >= 1
    assert all(u["user_id"] == "user-1" for u in uploads_1)


def test_authenticated_predict_endpoint_attaches_user():
    user = AuthUser(id="user-analyst-99", email="analyst@telecom.com")
    features = CustomerFeatures(
        tenure=12,
        MonthlyCharges=65.0,
        TotalCharges=780.0,
        gender="Male",
        SeniorCitizen="No",
        Partner="Yes",
        Dependents="Yes",
        PhoneService="Yes",
        MultipleLines="No",
        InternetService="DSL",
        OnlineSecurity="Yes",
        OnlineBackup="Yes",
        DeviceProtection="No",
        TechSupport="Yes",
        StreamingTV="No",
        StreamingMovies="No",
        Contract="One year",
        PaperlessBilling="No",
        PaymentMethod="Bank transfer (automatic)",
    )

    pred = run_coro(predict_single(features, current_user=user))
    assert "churn_probability" in pred

    user_history = run_coro(list_predictions(limit=10, current_user=user))
    assert len(user_history) > 0
    assert user_history[0]["user_id"] == "user-analyst-99"


def test_get_my_profile_requires_auth():
    user = AuthUser(id="user-abc", email="user@test.com", role="analyst", user_metadata={"company": "Telecom"})
    profile = run_coro(get_my_profile(current_user=user))
    assert profile["id"] == "user-abc"
    assert profile["email"] == "user@test.com"


def test_jwt_signature_and_expiration_enforcement(monkeypatch):
    from fastapi import HTTPException
    from app.core import auth as auth_module

    monkeypatch.setattr(auth_module.settings, "supabase_jwt_secret", "super-secret-signing-key")

    valid_payload = {
        "sub": "usr-sig-1",
        "email": "sig@churniq.com",
        "exp": int(time.time()) + 3600,
    }
    valid_token = create_mock_jwt(valid_payload, secret="super-secret-signing-key")
    decoded = verify_supabase_jwt(valid_token)
    assert decoded["sub"] == "usr-sig-1"

    bad_sig_token = create_mock_jwt(valid_payload, secret="wrong-secret")
    with pytest.raises(HTTPException) as exc_info:
        verify_supabase_jwt(bad_sig_token)
    assert exc_info.value.status_code == 401

    expired_payload = {
        "sub": "usr-exp-1",
        "exp": int(time.time()) - 60,
    }
    expired_token = create_mock_jwt(expired_payload, secret="super-secret-signing-key")
    with pytest.raises(HTTPException) as exc_exp:
        verify_supabase_jwt(expired_token)
    assert exc_exp.value.status_code == 401


def test_required_and_optional_auth_dependencies():
    from fastapi import HTTPException

    assert run_coro(get_current_user_optional(None)) is None
    with pytest.raises(HTTPException) as exc_info:
        run_coro(get_current_user_required(None))
    assert exc_info.value.status_code == 401


def test_production_fails_closed_without_jwt_secret(monkeypatch):
    from fastapi import HTTPException
    from app.core import auth as auth_module

    monkeypatch.setattr(auth_module.settings, "app_env", "production")
    monkeypatch.setattr(auth_module.settings, "supabase_jwt_secret", "")

    token = create_mock_jwt({"sub": "usr-prod-1", "exp": int(time.time()) + 3600})
    with pytest.raises(HTTPException) as exc_info:
        verify_supabase_jwt(token)
    assert exc_info.value.status_code == 401


def test_es256_jwks_verification(monkeypatch):
    from cryptography.hazmat.primitives import hashes
    from cryptography.hazmat.primitives.asymmetric import ec
    from cryptography.hazmat.primitives.asymmetric.utils import decode_dss_signature
    from fastapi import HTTPException
    from app.core import auth as auth_module

    private_key = ec.generate_private_key(ec.SECP256R1())
    pub_numbers = private_key.public_key().public_numbers()
    jwk = {
        "kty": "EC",
        "crv": "P-256",
        "alg": "ES256",
        "kid": "test-es256-kid",
        "x": _b64url_encode(pub_numbers.x.to_bytes(32, "big")),
        "y": _b64url_encode(pub_numbers.y.to_bytes(32, "big")),
    }
    monkeypatch.setattr(auth_module, "_fetch_jwks", lambda force_refresh=False: [jwk])

    header = _b64url_encode(json.dumps({"alg": "ES256", "typ": "JWT", "kid": "test-es256-kid"}).encode())
    payload = _b64url_encode(json.dumps({"sub": "usr-es256-1", "email": "ec@churniq.com", "exp": int(time.time()) + 3600}).encode())
    signing_input = f"{header}.{payload}".encode("utf-8")
    der_sig = private_key.sign(signing_input, ec.ECDSA(hashes.SHA256()))
    r, s = decode_dss_signature(der_sig)
    raw_sig = _b64url_encode(r.to_bytes(32, "big") + s.to_bytes(32, "big"))
    token = f"{header}.{payload}.{raw_sig}"

    decoded = verify_supabase_jwt(token)
    assert decoded["sub"] == "usr-es256-1"
    assert decoded["email"] == "ec@churniq.com"

    tampered = f"{header}.{payload}.{_b64url_encode(b'x' * 64)}"
    with pytest.raises(HTTPException) as exc_info:
        verify_supabase_jwt(tampered)
    assert exc_info.value.status_code == 401
