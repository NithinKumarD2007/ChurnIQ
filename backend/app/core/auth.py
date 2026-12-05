"""
Supabase Auth JWT verification and user identity dependency for FastAPI.

Supports both:
- ES256 asymmetric JWT verification via Supabase JWKS (`/.well-known/jwks.json`)
- HS256 symmetric HMAC-SHA256 verification via `SUPABASE_JWT_SECRET`

Fails closed in production (`APP_ENV=production`) when verification keys are missing.
"""

from __future__ import annotations

import base64
import hashlib
import hmac
import json
import logging
import time
import urllib.request
from typing import Any, Dict, List, Optional

from fastapi import HTTPException, Security, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pydantic import BaseModel

from app.core.config import get_settings

logger = logging.getLogger(__name__)
settings = get_settings()

security = HTTPBearer(auto_error=False)

_JWKS_CACHE: Dict[str, Any] = {"keys": [], "fetched_at": 0.0}
_JWKS_TTL_SECONDS = 3600


class AuthUser(BaseModel):
    id: str
    email: Optional[str] = None
    role: Optional[str] = "authenticated"
    app_metadata: Dict[str, Any] = {}
    user_metadata: Dict[str, Any] = {}


def _b64url_decode(s: str) -> bytes:
    """Decode base64url-encoded string with padding correction."""
    rem = len(s) % 4
    if rem > 0:
        s += "=" * (4 - rem)
    return base64.urlsafe_b64decode(s)


def _b64url_encode(b: bytes) -> str:
    """Encode bytes to base64url string without trailing padding."""
    return base64.urlsafe_b64encode(b).decode("ascii").rstrip("=")


def _is_production() -> bool:
    return (settings.app_env or "").strip().lower() == "production"


def _fetch_jwks(force_refresh: bool = False) -> List[Dict[str, Any]]:
    """Fetch and cache Supabase public JWKS keys."""
    now = time.time()
    if (
        not force_refresh
        and _JWKS_CACHE["keys"]
        and (now - _JWKS_CACHE["fetched_at"] < _JWKS_TTL_SECONDS)
    ):
        return _JWKS_CACHE["keys"]

    if not settings.is_supabase_configured or not settings.supabase_url:
        return []

    jwks_url = f"{settings.supabase_url.rstrip('/')}/auth/v1/.well-known/jwks.json"
    headers = {}
    if settings.supabase_anon_key:
        headers["apikey"] = settings.supabase_anon_key

    req = urllib.request.Request(jwks_url, headers=headers, method="GET")
    try:
        with urllib.request.urlopen(req, timeout=8) as resp:
            payload = json.loads(resp.read().decode("utf-8"))
        keys = payload.get("keys", [])
        _JWKS_CACHE["keys"] = keys
        _JWKS_CACHE["fetched_at"] = now
        return keys
    except Exception as exc:
        logger.warning("Failed to fetch Supabase JWKS: %s", exc)
        return _JWKS_CACHE["keys"]


def _verify_es256_signature(
    signing_input: bytes, raw_sig: str, kid: Optional[str]
) -> None:
    """Verify an ES256 (ECDSA P-256) JWT signature using Supabase JWKS."""
    try:
        from cryptography.exceptions import InvalidSignature
        from cryptography.hazmat.primitives import hashes
        from cryptography.hazmat.primitives.asymmetric import ec
        from cryptography.hazmat.primitives.asymmetric.utils import encode_dss_signature
    except ImportError as exc:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Server cryptography dependency is unavailable for ES256 verification.",
        ) from exc

    keys = _fetch_jwks()
    jwk = next((k for k in keys if not kid or k.get("kid") == kid), None)
    if jwk is None:
        keys = _fetch_jwks(force_refresh=True)
        jwk = next((k for k in keys if not kid or k.get("kid") == kid), None)

    if jwk is None or jwk.get("kty") != "EC":
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Unable to locate matching JWKS signing key.",
        )

    try:
        x = int.from_bytes(_b64url_decode(jwk["x"]), "big")
        y = int.from_bytes(_b64url_decode(jwk["y"]), "big")
        public_key = ec.EllipticCurvePublicNumbers(x, y, ec.SECP256R1()).public_key()

        sig_bytes = _b64url_decode(raw_sig)
        if len(sig_bytes) != 64:
            raise ValueError("Invalid ES256 signature length.")
        r = int.from_bytes(sig_bytes[:32], "big")
        s = int.from_bytes(sig_bytes[32:], "big")
        der_sig = encode_dss_signature(r, s)

        public_key.verify(der_sig, signing_input, ec.ECDSA(hashes.SHA256()))
    except InvalidSignature as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid token signature.",
        ) from exc
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail=f"ES256 token verification failed: {exc}",
        ) from exc


def _verify_hs256_signature(signing_input: bytes, raw_sig: str) -> None:
    """Verify an HS256 JWT signature; fails closed in production if secret is missing."""
    secret = settings.supabase_jwt_secret
    has_secret = bool(secret and "your-supabase" not in secret)

    if not has_secret:
        if _is_production():
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="JWT verification is not configured on the server.",
            )
        return

    expected_sig = _b64url_encode(
        hmac.new(secret.encode("utf-8"), signing_input, hashlib.sha256).digest()
    )
    if not hmac.compare_digest(raw_sig, expected_sig):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid token signature.",
        )


def verify_supabase_jwt(token: str) -> Dict[str, Any]:
    """
    Decode and verify claims of a Supabase JWT token.
    Supports ES256 (JWKS) and HS256 (HMAC-SHA256).
    """
    parts = token.strip().split(".")
    if len(parts) != 3:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Malformed JWT token structure.",
        )

    raw_header, raw_payload, raw_sig = parts

    try:
        header = json.loads(_b64url_decode(raw_header).decode("utf-8"))
        payload = json.loads(_b64url_decode(raw_payload).decode("utf-8"))
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail=f"Unable to parse token JSON: {str(e)}",
        )

    alg = header.get("alg")
    signing_input = f"{raw_header}.{raw_payload}".encode("utf-8")

    if alg == "ES256":
        _verify_es256_signature(signing_input, raw_sig, header.get("kid"))
    elif alg == "HS256":
        _verify_hs256_signature(signing_input, raw_sig)
    else:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail=f"Unsupported algorithm '{alg}'. Expected ES256 or HS256.",
        )

    # Expiration check
    exp = payload.get("exp")
    if exp and isinstance(exp, (int, float)):
        if time.time() > exp:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Authentication token has expired. Please log in again.",
            )

    return payload


async def get_current_user_optional(
    credentials: Optional[HTTPAuthorizationCredentials] = Security(security),
) -> Optional[AuthUser]:
    """Extract authenticated user if Bearer token is provided; otherwise return None."""
    if not credentials or not credentials.credentials:
        return None

    payload = verify_supabase_jwt(credentials.credentials)
    user_id = payload.get("sub")
    if not user_id:
        return None

    return AuthUser(
        id=user_id,
        email=payload.get("email"),
        role=payload.get("role", "authenticated"),
        app_metadata=payload.get("app_metadata", {}),
        user_metadata=payload.get("user_metadata", {}),
    )


async def get_current_user_required(
    credentials: Optional[HTTPAuthorizationCredentials] = Security(security),
) -> AuthUser:
    """Enforce valid authentication for protected routes."""
    if not credentials or not credentials.credentials:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required. Provide a valid Bearer token.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    user = await get_current_user_optional(credentials)
    if not user:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid user session.",
            headers={"WWW-Authenticate": "Bearer"},
        )
    return user
