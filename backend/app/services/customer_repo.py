"""
Customer and Prediction Data Repository.

Supports explicit Batch / Workspace modes:
- source="latest": most recent bulk upload batch for the authenticated user
- source="batch" (with upload_id): a specific persisted bulk upload batch
- source="all": all persisted uploaded/scored customer records (no demo CSV)
- source="demo": explicitly requested IBM Telco reference dataset

Never silently falls back to the demo CSV when the live workspace is empty.
"""

from __future__ import annotations

import json
import logging
import sys
import types
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

# Prevent Windows Application Control from failing on optional pyarrow._compute DLL
if "pyarrow" not in sys.modules:
    _pa = types.ModuleType("pyarrow")
    _pa.__version__ = "0.0.0"
    _pa.Table = type("_DummyTable", (), {})
    _pa.RecordBatch = type("_DummyRecordBatch", (), {})
    _pa.Array = type("_DummyArray", (), {})
    _pa.ChunkedArray = type("_DummyChunkedArray", (), {})
    sys.modules["pyarrow"] = _pa
import pandas as pd

from app.core.config import get_settings

logger = logging.getLogger(__name__)

DATA_CSV_PATH = Path(__file__).resolve().parent.parent.parent / "artifacts" / "telco_churn_processed.csv"
RAW_DATA_PATH = Path(__file__).resolve().parent.parent.parent / "training" / "data" / "telco_churn.csv"


class CustomerRepository:
    _instance: Optional[CustomerRepository] = None

    def __init__(self):
        self._df: Optional[pd.DataFrame] = None
        self._predictions: List[Dict[str, Any]] = []
        self._bulk_uploads: List[Dict[str, Any]] = []
        self._batch_rows_cache: Dict[str, List[Dict[str, Any]]] = {}
        self._sb_customers_cache: Optional[pd.DataFrame] = None
        self._load_demo_csv()

    @classmethod
    def get(cls) -> CustomerRepository:
        if cls._instance is None:
            cls._instance = cls()
        return cls._instance

    def _load_demo_csv(self):
        path = DATA_CSV_PATH if DATA_CSV_PATH.exists() else RAW_DATA_PATH
        if not path.exists():
            logger.warning("Demo dataset not found at %s", path)
            self._df = pd.DataFrame()
            return

        df = pd.read_csv(path)
        if "customerID" not in df.columns:
            df.insert(0, "customerID", [f"DEMO-{1000 + i}" for i in range(len(df))])

        if "Churn" in df.columns and df["Churn"].dtype != object:
            df["Churn"] = df["Churn"].map({1: "Yes", 0: "No"})

        self._df = df
        logger.info("Loaded %d IBM Telco demo records (available via source=demo).", len(df))

    def _normalize_churn_label(self, val: Any) -> Optional[str]:
        if val is None or (isinstance(val, float) and pd.isna(val)):
            return None
        s = str(val).strip()
        if s in ("Yes", "yes", "1", "true", "True"):
            return "Yes"
        if s in ("No", "no", "0", "false", "False"):
            return "No"
        return None

    def _map_feature_row_to_supabase_customer(
        self, record: Dict[str, Any], customer_id: Optional[str] = None
    ) -> Optional[Dict[str, Any]]:
        cid = str(customer_id or record.get("customerID") or record.get("customer_id") or "").strip()
        if not cid:
            return None
        sc = str(record.get("SeniorCitizen", "No")).strip()
        sc_norm = "Yes" if sc in ("1", "true", "True", "yes", "Yes") else "No"
        churn_norm = self._normalize_churn_label(record.get("Churn"))
        return {
            "customer_id": cid,
            "gender": record.get("gender") if record.get("gender") in ("Male", "Female") else None,
            "senior_citizen": sc_norm,
            "partner": record.get("Partner") if record.get("Partner") in ("Yes", "No") else None,
            "dependents": record.get("Dependents") if record.get("Dependents") in ("Yes", "No") else None,
            "tenure": max(0, int(record.get("tenure", 0) or 0)),
            "phone_service": record.get("PhoneService") if record.get("PhoneService") in ("Yes", "No") else None,
            "multiple_lines": record.get("MultipleLines"),
            "internet_service": record.get("InternetService") if record.get("InternetService") in ("DSL", "Fiber optic", "No") else None,
            "online_security": record.get("OnlineSecurity"),
            "online_backup": record.get("OnlineBackup"),
            "device_protection": record.get("DeviceProtection"),
            "tech_support": record.get("TechSupport"),
            "streaming_tv": record.get("StreamingTV"),
            "streaming_movies": record.get("StreamingMovies"),
            "contract": record.get("Contract") if record.get("Contract") in ("Month-to-month", "One year", "Two year") else "Month-to-month",
            "paperless_billing": record.get("PaperlessBilling") if record.get("PaperlessBilling") in ("Yes", "No") else None,
            "payment_method": record.get("PaymentMethod") or "Electronic check",
            "monthly_charges": max(0.0, float(record.get("MonthlyCharges", 0.0) or 0.0)),
            "total_charges": max(0.0, float(record.get("TotalCharges", 0.0) or 0.0)),
            "churn": churn_norm,
        }

    def _map_supabase_customer_to_telco(self, row: Dict[str, Any]) -> Dict[str, Any]:
        return {
            "customerID": row.get("customer_id"),
            "gender": row.get("gender") or "Female",
            "SeniorCitizen": row.get("senior_citizen") or "No",
            "Partner": row.get("partner") or "No",
            "Dependents": row.get("dependents") or "No",
            "tenure": int(row.get("tenure") or 0),
            "PhoneService": row.get("phone_service") or "No",
            "MultipleLines": row.get("multiple_lines") or "No",
            "InternetService": row.get("internet_service") or "No",
            "OnlineSecurity": row.get("online_security") or "No",
            "OnlineBackup": row.get("online_backup") or "No",
            "DeviceProtection": row.get("device_protection") or "No",
            "TechSupport": row.get("tech_support") or "No",
            "StreamingTV": row.get("streaming_tv") or "No",
            "StreamingMovies": row.get("streaming_movies") or "No",
            "Contract": row.get("contract") or "Month-to-month",
            "PaperlessBilling": row.get("paperless_billing") or "No",
            "PaymentMethod": row.get("payment_method") or "Electronic check",
            "MonthlyCharges": float(row.get("monthly_charges") or 0.0),
            "TotalCharges": float(row.get("total_charges") or 0.0),
            "Churn": self._normalize_churn_label(row.get("churn")),
        }

    def _supabase_headers(self, prefer: str = "return=minimal") -> Optional[Dict[str, str]]:
        settings = get_settings()
        if not settings.is_supabase_configured or not settings.supabase_service_role_key:
            return None
        if "your-supabase" in settings.supabase_service_role_key:
            return None
        return {
            "Content-Type": "application/json",
            "apikey": settings.supabase_service_role_key,
            "Authorization": f"Bearer {settings.supabase_service_role_key}",
            "Prefer": prefer,
        }

    def _supabase_url(self, path: str) -> str:
        settings = get_settings()
        return f"{settings.supabase_url.rstrip('/')}/rest/v1/{path}"

    def _persist_to_supabase(self, table: str, row: Any, returning: bool = False) -> Any:
        """Persist one or more records to Supabase PostgREST when configured."""
        headers = self._supabase_headers(
            prefer="return=representation" if returning else "return=minimal"
        )
        if not headers:
            return None

        url = self._supabase_url(table)
        req = urllib.request.Request(
            url,
            data=json.dumps(row).encode("utf-8"),
            headers=headers,
            method="POST",
        )
        try:
            with urllib.request.urlopen(req, timeout=10) as resp:
                if returning:
                    body = resp.read().decode("utf-8", errors="replace")
                    return json.loads(body) if body else None
                return True
        except urllib.error.HTTPError as exc:
            err_body = exc.read().decode("utf-8", errors="replace")
            # Retry without customer_id if FK to public.customers rejects a custom ID
            if table == "predictions" and exc.code in (400, 409) and "23503" in err_body:
                if isinstance(row, dict) and row.get("customer_id") is not None:
                    retry_row = dict(row)
                    retry_row["customer_id"] = None
                    return self._persist_to_supabase(table, retry_row, returning=returning)
                if isinstance(row, list) and any(r.get("customer_id") is not None for r in row):
                    retry_batch = [dict(r, customer_id=None) for r in row]
                    return self._persist_to_supabase(table, retry_batch, returning=returning)
            logger.warning(
                "Supabase persistence to '%s' failed (HTTP %s): %s",
                table,
                exc.code,
                err_body[:200],
            )
            return None
        except Exception as exc:
            logger.warning("Supabase persistence to '%s' failed: %s", table, exc)
            return None

    def _fetch_from_supabase(self, query_path: str) -> Optional[List[Dict[str, Any]]]:
        """Read records from Supabase PostgREST when configured."""
        headers = self._supabase_headers(prefer="return=representation")
        if not headers:
            return None

        req = urllib.request.Request(
            self._supabase_url(query_path),
            headers=headers,
            method="GET",
        )
        try:
            with urllib.request.urlopen(req, timeout=10) as resp:
                body = resp.read().decode("utf-8", errors="replace")
                return json.loads(body) if body else []
        except Exception as exc:
            logger.warning("Supabase read from '%s' failed: %s", query_path, exc)
            return None

    def _fetch_all_from_supabase(
        self, base_query_path: str, page_size: int = 1000, max_pages: int = 50
    ) -> Optional[List[Dict[str, Any]]]:
        """Paginate through Supabase PostgREST to retrieve all matching rows without a 500/1000 cap."""
        headers = self._supabase_headers(prefer="return=representation")
        if not headers:
            return None

        sep = "&" if "?" in base_query_path else "?"
        all_rows: List[Dict[str, Any]] = []
        for page in range(max_pages):
            offset = page * page_size
            paged_path = f"{base_query_path}{sep}limit={page_size}&offset={offset}"
            req = urllib.request.Request(
                self._supabase_url(paged_path),
                headers=headers,
                method="GET",
            )
            try:
                with urllib.request.urlopen(req, timeout=15) as resp:
                    body = resp.read().decode("utf-8", errors="replace")
                    chunk = json.loads(body) if body else []
            except Exception as exc:
                logger.warning("Supabase paginated read from '%s' failed at offset %d: %s", base_query_path, offset, exc)
                return all_rows if all_rows else None

            if not chunk:
                break
            all_rows.extend(chunk)
            if len(chunk) < page_size:
                break
        return all_rows

    def upsert_customer(self, features: Dict[str, Any], customer_id: Optional[str] = None) -> bool:
        """Persist a single customer record into Supabase public.customers."""
        row = self._map_feature_row_to_supabase_customer(features, customer_id=customer_id)
        if not row:
            return False
        headers = self._supabase_headers(prefer="resolution=merge-duplicates,return=minimal")
        if not headers:
            return False
        req = urllib.request.Request(
            self._supabase_url("customers?on_conflict=customer_id"),
            data=json.dumps(row).encode("utf-8"),
            headers=headers,
            method="POST",
        )
        try:
            with urllib.request.urlopen(req, timeout=8):
                self._sb_customers_cache = None
                return True
        except Exception as exc:
            logger.warning("Supabase customer upsert failed: %s", exc)
            return False

    def upsert_customers_bulk(self, records: List[Dict[str, Any]], chunk_size: int = 500) -> int:
        """Batch-persist ALL scored CSV customer rows into Supabase public.customers in chunks."""
        rows = []
        seen_ids = set()
        for r in records:
            mapped = self._map_feature_row_to_supabase_customer(r)
            if mapped and mapped["customer_id"] not in seen_ids:
                seen_ids.add(mapped["customer_id"])
                rows.append(mapped)
        if not rows:
            return 0
        headers = self._supabase_headers(prefer="resolution=merge-duplicates,return=minimal")
        if not headers:
            return 0

        persisted = 0
        for start in range(0, len(rows), chunk_size):
            chunk = rows[start : start + chunk_size]
            req = urllib.request.Request(
                self._supabase_url("customers?on_conflict=customer_id"),
                data=json.dumps(chunk).encode("utf-8"),
                headers=headers,
                method="POST",
            )
            try:
                with urllib.request.urlopen(req, timeout=20):
                    persisted += len(chunk)
            except Exception as exc:
                logger.warning("Supabase bulk customer upsert failed at offset %d: %s", start, exc)
                break
        self._sb_customers_cache = None
        return persisted

    def _normalize_prediction_row(self, row: Dict[str, Any]) -> Dict[str, Any]:
        risk = row.get("risk_level") or row.get("risk_category")
        source = row.get("prediction_type") or row.get("prediction_source") or "single"
        return {
            "id": str(row.get("id", "")),
            "user_id": row.get("user_id"),
            "customer_id": row.get("customer_id"),
            "bulk_upload_id": str(row.get("bulk_upload_id")) if row.get("bulk_upload_id") else None,
            "prediction_type": source,
            "prediction_source": source,
            "churn_probability": float(row.get("churn_probability", 0.0)),
            "churn_prediction": bool(row.get("churn_prediction", False)),
            "risk_level": risk,
            "risk_category": risk,
            "risk_score": float(row.get("risk_score", 0.0)),
            "top_risk_factors": row.get("top_risk_factors") or [],
            "retention_recommendations": row.get("retention_recommendations") or [],
            "model_version": row.get("model_version", "1.0.0"),
            "created_at": row.get("created_at"),
        }

    def record_prediction(self, prediction_payload: Dict[str, Any], user_id: Optional[str] = None):
        """Persist prediction outcome with user association for RLS user isolation."""
        record = dict(prediction_payload)
        record["user_id"] = user_id
        record["id"] = f"pred-{len(self._predictions) + 1}"
        record["created_at"] = datetime.now(timezone.utc).isoformat()
        self._predictions.append(record)

        pred_data = record.get("prediction", {})
        inserted = self._persist_to_supabase(
            "predictions",
            {
                "user_id": user_id,
                "customer_id": record.get("customer_id"),
                "prediction_type": record.get("prediction_source", "single"),
                "churn_probability": record.get("churn_probability", pred_data.get("churn_probability", 0.0)),
                "churn_prediction": pred_data.get("churn_prediction", False),
                "risk_level": record.get("risk_level", pred_data.get("risk_level", "Low")),
                "risk_score": pred_data.get("risk_score", 0.0),
                "top_risk_factors": pred_data.get("top_risk_factors", []),
                "retention_recommendations": pred_data.get("retention_recommendations", []),
                "model_version": pred_data.get("model_version", "1.0.0"),
            },
            returning=True,
        )
        if isinstance(inserted, list) and inserted:
            record["id"] = str(inserted[0].get("id", record["id"]))
            record["created_at"] = inserted[0].get("created_at", record["created_at"])
        return record

    def record_bulk_predictions(
        self,
        bulk_results: List[Dict[str, Any]],
        cleaned_records: Optional[List[Dict[str, Any]]] = None,
        user_id: Optional[str] = None,
        bulk_upload_id: Optional[str] = None,
        model_version: str = "1.0.0",
        chunk_size: int = 500,
    ) -> int:
        """Persist ALL individual bulk CSV prediction rows linked to a bulk_upload_id (no 500 cap)."""
        supabase_batch = []
        enriched_batch_rows = []
        now_iso = datetime.now(timezone.utc).isoformat()

        for idx, r in enumerate(bulk_results):
            cid = r.get("customerID") or r.get("customer_id")
            risk = r.get("risk_level", "Low")
            raw_feat = cleaned_records[idx] if cleaned_records and idx < len(cleaned_records) else {}

            local_record = {
                "id": f"pred-{len(self._predictions) + 1}",
                "user_id": user_id,
                "customer_id": cid,
                "bulk_upload_id": bulk_upload_id,
                "prediction_type": "bulk",
                "prediction_source": "bulk",
                "churn_probability": r.get("churn_probability", 0.0),
                "churn_prediction": bool(r.get("churn_prediction", False)),
                "risk_level": risk,
                "risk_category": risk,
                "risk_score": r.get("risk_score", 0.0),
                "model_version": model_version,
                "created_at": now_iso,
            }
            self._predictions.append(local_record)

            enriched = dict(raw_feat)
            enriched.update({
                "customerID": cid or f"ROW-{idx + 1}",
                "SeniorCitizen": "Yes" if str(raw_feat.get("SeniorCitizen", "No")).strip() in ("1", "true", "True", "yes", "Yes") else "No",
                "Churn": self._normalize_churn_label(raw_feat.get("Churn")),
                "churn_probability": float(r.get("churn_probability", 0.0)),
                "churn_prediction": bool(r.get("churn_prediction", False)),
                "risk_level": risk,
                "risk_score": float(r.get("risk_score", 0.0)),
                "tenure": int(r.get("tenure", raw_feat.get("tenure", 0)) or 0),
                "MonthlyCharges": float(r.get("MonthlyCharges", raw_feat.get("MonthlyCharges", 0.0)) or 0.0),
                "TotalCharges": float(raw_feat.get("TotalCharges", 0.0) or 0.0),
                "Contract": r.get("Contract") or raw_feat.get("Contract") or "Month-to-month",
                "InternetService": r.get("InternetService") or raw_feat.get("InternetService") or "No",
                "PaymentMethod": raw_feat.get("PaymentMethod") or "Electronic check",
                "gender": raw_feat.get("gender") or "Female",
            })
            enriched_batch_rows.append(enriched)

            sb_upload_id = (
                bulk_upload_id
                if bulk_upload_id and not str(bulk_upload_id).startswith("bulk-")
                else None
            )
            supabase_batch.append({
                "user_id": user_id,
                "customer_id": cid or None,
                "bulk_upload_id": sb_upload_id,
                "prediction_type": "bulk",
                "churn_probability": r.get("churn_probability", 0.0),
                "churn_prediction": bool(r.get("churn_prediction", False)),
                "risk_level": risk,
                "risk_score": r.get("risk_score", 0.0),
                "top_risk_factors": [],
                "retention_recommendations": [],
                "model_version": model_version,
            })

        if bulk_upload_id:
            self._batch_rows_cache[str(bulk_upload_id)] = enriched_batch_rows

        for start in range(0, len(supabase_batch), chunk_size):
            self._persist_to_supabase("predictions", supabase_batch[start : start + chunk_size], returning=False)
        return len(bulk_results)

    def get_prediction_history(self, user_id: Optional[str] = None, limit: Optional[int] = None) -> List[Dict[str, Any]]:
        """Return predictions from Supabase PostgreSQL (filtered by user_id), without a 50-row cap."""
        params = ["select=*", "order=created_at.desc"]
        if user_id:
            params.append(f"user_id=eq.{urllib.parse.quote(user_id, safe='')}")
        if limit is not None:
            params.append(f"limit={int(limit)}")
            sb_rows = self._fetch_from_supabase(f"predictions?{'&'.join(params)}")
        else:
            sb_rows = self._fetch_all_from_supabase(f"predictions?{'&'.join(params)}")
        if sb_rows is not None and len(sb_rows) > 0:
            return [self._normalize_prediction_row(r) for r in sb_rows]

        if user_id:
            user_preds = [p for p in self._predictions if p.get("user_id") == user_id]
        else:
            user_preds = self._predictions
        ordered = list(reversed(user_preds))
        return ordered[:limit] if limit is not None else ordered

    def record_bulk_upload(self, bulk_payload: Dict[str, Any], user_id: Optional[str] = None):
        """Persist bulk upload job linked to authenticated user."""
        record = dict(bulk_payload)
        record["user_id"] = user_id
        record["id"] = f"bulk-{len(self._bulk_uploads) + 1}"
        record["created_at"] = datetime.now(timezone.utc).isoformat()

        inserted = self._persist_to_supabase(
            "bulk_uploads",
            {
                "user_id": user_id,
                "file_name": record.get("file_name", "upload.csv"),
                "total_records": record.get("total_records", 0),
                "high_risk_count": record.get("high_risk_count", 0),
                "medium_risk_count": record.get("medium_risk_count", 0),
                "low_risk_count": record.get("low_risk_count", 0),
                "average_churn_probability": record.get("average_churn_probability", 0.0),
            },
            returning=True,
        )
        if isinstance(inserted, list) and inserted and inserted[0].get("id"):
            record["supabase_id"] = str(inserted[0]["id"])
            record["id"] = record["supabase_id"]
            record["created_at"] = inserted[0].get("created_at", record["created_at"])

        self._bulk_uploads.append(record)
        return record

    def list_bulk_uploads(self, user_id: Optional[str] = None, limit: int = 50) -> List[Dict[str, Any]]:
        """Return uploaded batches for the user (newest first)."""
        params = ["select=*", "order=created_at.desc", f"limit={int(limit)}"]
        if user_id:
            params.append(f"user_id=eq.{urllib.parse.quote(user_id, safe='')}")
        sb_rows = self._fetch_from_supabase(f"bulk_uploads?{'&'.join(params)}")
        if sb_rows is not None:
            return [
                {
                    "id": str(r.get("id")),
                    "user_id": r.get("user_id"),
                    "file_name": r.get("file_name"),
                    "total_records": int(r.get("total_records") or 0),
                    "high_risk_count": int(r.get("high_risk_count") or 0),
                    "medium_risk_count": int(r.get("medium_risk_count") or 0),
                    "low_risk_count": int(r.get("low_risk_count") or 0),
                    "average_churn_probability": float(r.get("average_churn_probability") or 0.0),
                    "created_at": r.get("created_at"),
                }
                for r in sb_rows
            ]

        items = [b for b in self._bulk_uploads if b.get("user_id") == user_id] if user_id else list(self._bulk_uploads)
        return list(reversed(items))[:limit]

    def _get_batch_rows(self, upload_id: str, user_id: Optional[str] = None) -> List[Dict[str, Any]]:
        """Load ALL enriched customer + prediction rows for a specific batch (no 1000/500 cap)."""
        cached = self._batch_rows_cache.get(str(upload_id))
        if cached is not None:
            return cached

        params = [
            "select=*",
            f"bulk_upload_id=eq.{urllib.parse.quote(str(upload_id), safe='')}",
            "order=created_at.asc",
        ]
        if user_id:
            params.append(f"user_id=eq.{urllib.parse.quote(user_id, safe='')}")
        sb_preds = self._fetch_all_from_supabase(f"predictions?{'&'.join(params)}")
        if not sb_preds:
            return []

        customer_ids = list({p.get("customer_id") for p in sb_preds if p.get("customer_id")})
        customer_map: Dict[str, Dict[str, Any]] = {}
        for start in range(0, len(customer_ids), 200):
            chunk_ids = customer_ids[start : start + 200]
            in_list = ",".join(urllib.parse.quote(str(cid), safe="") for cid in chunk_ids)
            sb_custs = self._fetch_from_supabase(f"customers?select=*&customer_id=in.({in_list})")
            if sb_custs:
                for c in sb_custs:
                    mapped = self._map_supabase_customer_to_telco(c)
                    customer_map[str(mapped["customerID"])] = mapped

        rows = []
        for idx, p in enumerate(sb_preds):
            cid = p.get("customer_id") or f"ROW-{idx + 1}"
            base = dict(customer_map.get(str(cid), {}))
            base.update({
                "customerID": cid,
                "gender": base.get("gender") or "Female",
                "SeniorCitizen": base.get("SeniorCitizen") or "No",
                "tenure": int(base.get("tenure") or 0),
                "Contract": base.get("Contract") or "Month-to-month",
                "InternetService": base.get("InternetService") or "No",
                "PaymentMethod": base.get("PaymentMethod") or "Electronic check",
                "MonthlyCharges": float(base.get("MonthlyCharges") or 0.0),
                "TotalCharges": float(base.get("TotalCharges") or 0.0),
                "Churn": self._normalize_churn_label(base.get("Churn")),
                "churn_probability": float(p.get("churn_probability") or 0.0),
                "churn_prediction": bool(p.get("churn_prediction", False)),
                "risk_level": p.get("risk_level") or "Low",
                "risk_score": float(p.get("risk_score") or 0.0),
            })
            rows.append(base)
        return rows

    def get_bulk_upload_results(
        self, upload_id: str, user_id: Optional[str] = None
    ) -> Optional[Dict[str, Any]]:
        """Return batch summary and its persisted scored customer rows (user-isolated)."""
        uploads = self.list_bulk_uploads(user_id=user_id, limit=100)
        summary = next((u for u in uploads if str(u.get("id")) == str(upload_id)), None)
        if not summary:
            return None

        rows = self._get_batch_rows(str(upload_id), user_id=user_id)
        return {
            "bulk_upload_id": str(summary["id"]),
            "file_name": summary.get("file_name"),
            "total_records": summary.get("total_records", len(rows)),
            "high_risk_count": summary.get("high_risk_count", 0),
            "medium_risk_count": summary.get("medium_risk_count", 0),
            "low_risk_count": summary.get("low_risk_count", 0),
            "average_churn_probability": summary.get("average_churn_probability", 0.0),
            "created_at": summary.get("created_at"),
            "results": rows,
        }

    def resolve_workspace_df(
        self,
        source: str = "latest",
        upload_id: Optional[str] = None,
        user_id: Optional[str] = None,
    ) -> Tuple[pd.DataFrame, str, Optional[str]]:
        """
        Resolve the active workspace DataFrame without silent demo fallback.
        Returns (dataframe, resolved_source, resolved_upload_id).
        """
        src = (source or "latest").strip().lower()

        if src == "demo":
            df = self._df.copy() if self._df is not None else pd.DataFrame()
            return df, "demo", None

        if upload_id or src == "batch":
            target_id = str(upload_id) if upload_id else None
            if not target_id:
                return pd.DataFrame(), "empty", None
            uploads = self.list_bulk_uploads(user_id=user_id, limit=100)
            if not any(str(u.get("id")) == target_id for u in uploads):
                return pd.DataFrame(), "empty", None
            rows = self._get_batch_rows(target_id, user_id=user_id)
            return (pd.DataFrame(rows) if rows else pd.DataFrame()), "batch", target_id

        if src == "all":
            sb_custs = self._fetch_all_from_supabase("customers?select=*&order=created_at.desc")
            if sb_custs is not None:
                if not sb_custs:
                    return pd.DataFrame(), "empty", None
                df = pd.DataFrame([self._map_supabase_customer_to_telco(r) for r in sb_custs])
                # Deduplicate by customerID (keep most recent record)
                df = df.drop_duplicates(subset=["customerID"], keep="first")
                preds = self.get_prediction_history(user_id=user_id, limit=None)
                pred_map: Dict[str, Dict[str, Any]] = {}
                for p in preds:
                    cid = p.get("customer_id")
                    if cid and str(cid) not in pred_map:
                        pred_map[str(cid)] = p
                if pred_map:
                    df["risk_level"] = df["customerID"].map(lambda x: pred_map.get(str(x), {}).get("risk_level"))
                    df["churn_probability"] = df["customerID"].map(lambda x: pred_map.get(str(x), {}).get("churn_probability"))
                    df["churn_prediction"] = df["customerID"].map(lambda x: pred_map.get(str(x), {}).get("churn_prediction"))
                return df, "all", None

            # Offline fallback: aggregate & deduplicate local uploaded batches only (never demo CSV)
            all_rows: List[Dict[str, Any]] = []
            for rows in reversed(list(self._batch_rows_cache.values())):
                all_rows.extend(rows)
            if not all_rows:
                return pd.DataFrame(), "empty", None
            df = pd.DataFrame(all_rows).drop_duplicates(subset=["customerID"], keep="first")
            return df, "all", None

        # Default: "latest" uploaded batch
        uploads = self.list_bulk_uploads(user_id=user_id, limit=1)
        if not uploads:
            return pd.DataFrame(), "empty", None
        latest_id = str(uploads[0]["id"])
        rows = self._get_batch_rows(latest_id, user_id=user_id)
        if not rows:
            return pd.DataFrame(), "empty", latest_id
        return pd.DataFrame(rows), "batch", latest_id

    def _active_label_info(self, df: pd.DataFrame) -> Tuple[Optional[str], bool]:
        """Return (label_column_name, is_actual_historical_label)."""
        if df is None or len(df) == 0:
            return None, False
        if "Churn" in df.columns:
            valid = df["Churn"].dropna()
            if len(valid) > 0 and valid.isin(["Yes", "No"]).any():
                return "Churn", True
        if "churn_prediction" in df.columns:
            valid = df["churn_prediction"].dropna()
            if len(valid) > 0:
                return "churn_prediction", False
        return None, False

    def _with_effective_churn(self, df: pd.DataFrame) -> Tuple[pd.DataFrame, bool]:
        """Attach `_effective_churn` ('Yes'/'No') using actual Churn if present, else predicted."""
        col, is_actual = self._active_label_info(df)
        work = df.copy()
        if col == "Churn":
            work["_effective_churn"] = work["Churn"].where(work["Churn"].isin(["Yes", "No"]), None)
        elif col == "churn_prediction":
            work["_effective_churn"] = work["churn_prediction"].map(lambda v: "Yes" if bool(v) else "No")
        else:
            work["_effective_churn"] = None
        return work, is_actual

    def list_customers(
        self,
        page: int = 1,
        page_size: int = 10,
        search: Optional[str] = None,
        churn_filter: Optional[str] = None,
        contract_filter: Optional[str] = None,
        sort_by: Optional[str] = None,
        sort_order: str = "desc",
        source: str = "latest",
        upload_id: Optional[str] = None,
        user_id: Optional[str] = None,
    ) -> Dict[str, Any]:
        df, resolved_source, resolved_upload_id = self.resolve_workspace_df(
            source=source, upload_id=upload_id, user_id=user_id
        )
        if df is None or len(df) == 0:
            return {
                "total": 0,
                "page": page,
                "page_size": page_size,
                "total_pages": 0,
                "source": resolved_source,
                "upload_id": resolved_upload_id,
                "items": [],
            }

        filtered = df.copy()
        if search:
            s = search.strip().lower()
            filtered = filtered[filtered["customerID"].astype(str).str.lower().str.contains(s, na=False)]

        if churn_filter and "Churn" in filtered.columns:
            normalized = churn_filter.strip().lower()
            if normalized in ("yes", "churned", "1", "true"):
                filtered = filtered[filtered["Churn"] == "Yes"]
            elif normalized in ("no", "retained", "0", "false"):
                filtered = filtered[filtered["Churn"] == "No"]

        if contract_filter and "Contract" in filtered.columns:
            filtered = filtered[filtered["Contract"] == contract_filter]

        sort_col_map = {
            "tenure": "tenure",
            "monthly_charges": "MonthlyCharges",
            "MonthlyCharges": "MonthlyCharges",
            "total_charges": "TotalCharges",
            "TotalCharges": "TotalCharges",
            "churn_probability": "churn_probability",
        }
        col = sort_col_map.get(sort_by or "")
        if col and col in filtered.columns:
            filtered = filtered.sort_values(by=col, ascending=(sort_order == "asc"))

        total = len(filtered)
        total_pages = max(1, (total + page_size - 1) // page_size)
        start = (page - 1) * page_size
        end = start + page_size

        rows = []
        for r in filtered.iloc[start:end].to_dict(orient="records"):
            for k in ("Churn", "risk_level", "churn_probability"):
                if k in r and isinstance(r[k], float) and pd.isna(r[k]):
                    r[k] = None
            rows.append(r)

        return {
            "total": total,
            "page": page,
            "page_size": page_size,
            "total_pages": total_pages,
            "source": resolved_source,
            "upload_id": resolved_upload_id,
            "items": rows,
        }

    def get_customer(self, customer_id: str, user_id: Optional[str] = None) -> Optional[Dict[str, Any]]:
        # Check live batches first
        for rows in reversed(list(self._batch_rows_cache.values())):
            for r in rows:
                if str(r.get("customerID")) == customer_id:
                    return dict(r)

        # Check Supabase customers
        sb_rows = self._fetch_from_supabase(
            f"customers?select=*&customer_id=eq.{urllib.parse.quote(customer_id, safe='')}&limit=1"
        )
        if sb_rows:
            return self._map_supabase_customer_to_telco(sb_rows[0])

        # Check demo CSV explicitly by ID
        if self._df is not None and len(self._df) > 0:
            match = self._df[self._df["customerID"] == customer_id]
            if not match.empty:
                return match.iloc[0].to_dict()
        return None

    def total_predictions_count(self) -> int:
        return len(self._predictions)

    def get_customer_predictions(self, customer_id: str, user_id: Optional[str] = None) -> List[Dict[str, Any]]:
        preds = [
            p for p in self._predictions
            if p.get("customer_id") == customer_id and (user_id is None or p.get("user_id") == user_id)
        ]
        return list(reversed(preds))

    def get_prediction_by_id(self, prediction_id: str, user_id: Optional[str] = None) -> Optional[Dict[str, Any]]:
        params = ["select=*", f"id=eq.{urllib.parse.quote(prediction_id, safe='')}", "limit=1"]
        if user_id:
            params.append(f"user_id=eq.{urllib.parse.quote(user_id, safe='')}")
        sb_rows = self._fetch_from_supabase(f"predictions?{'&'.join(params)}")
        if sb_rows:
            return self._normalize_prediction_row(sb_rows[0])

        for p in self._predictions:
            if p.get("id") == prediction_id:
                if user_id and p.get("user_id") != user_id:
                    return None
                return p
        return None

    def _tenure_group_series(self, df: pd.DataFrame) -> pd.Series:
        bins = [-1, 12, 24, 48, 1000]
        labels = ["0–12 months", "13–24 months", "25–48 months", "49–72 months"]
        return pd.cut(df["tenure"], bins=bins, labels=labels)

    def _charge_range_series(self, df: pd.DataFrame) -> pd.Series:
        bins = [-1, 35, 70, 100, 10000]
        labels = ["$0–$35", "$35–$70", "$70–$100", "$100+"]
        return pd.cut(df["MonthlyCharges"], bins=bins, labels=labels)

    def _churn_rate_by(self, df: pd.DataFrame, group_col: Any, key_name: str) -> List[Dict[str, Any]]:
        work = df if "_effective_churn" in df.columns else self._with_effective_churn(df)[0]
        grouped = work.groupby(group_col, observed=False)
        rows = []
        for cat, grp in grouped:
            total = len(grp)
            if total == 0:
                continue
            churned = int((grp["_effective_churn"] == "Yes").sum())
            rate_pct = round((churned / total) * 100, 1)
            rows.append({
                key_name: str(cat),
                "churn_rate": rate_pct,
                "count": total,
                "churned": churned,
                "retained": total - churned,
            })
        return rows

    def get_dashboard_analytics(self, df: pd.DataFrame) -> Dict[str, Any]:
        if df is None or len(df) == 0:
            return {
                "has_actual_labels": False,
                "monthly_charges_comparison": [],
                "contract_analysis": [],
                "tenure_analysis": [],
                "payment_method_analysis": [],
            }

        work, is_actual = self._with_effective_churn(df)
        retained_vals = work.loc[work["_effective_churn"] == "No", "MonthlyCharges"]
        churned_vals = work.loc[work["_effective_churn"] == "Yes", "MonthlyCharges"]
        retained_avg = float(retained_vals.mean()) if len(retained_vals) > 0 else 0.0
        churned_avg = float(churned_vals.mean()) if len(churned_vals) > 0 else 0.0
        monthly_charges_comparison = [
            {"group": "Retained" if is_actual else "Predicted Retained", "avg_monthly_charges": round(retained_avg, 2)},
            {"group": "Churned" if is_actual else "Predicted Churn", "avg_monthly_charges": round(churned_avg, 2)},
        ]

        contract_rows = self._churn_rate_by(work, "Contract", "contract")
        tenure_rows = self._churn_rate_by(work, self._tenure_group_series(work), "tenure_group")
        payment_rows = self._churn_rate_by(work, "PaymentMethod", "payment_method")

        return {
            "has_actual_labels": is_actual,
            "monthly_charges_comparison": monthly_charges_comparison,
            "contract_analysis": [
                {"contract": r["contract"], "churned": r["churned"], "retained": r["retained"]}
                for r in contract_rows
            ],
            "tenure_analysis": [
                {"tenure_group": r["tenure_group"], "churn_rate": r["churn_rate"]}
                for r in tenure_rows
            ],
            "payment_method_analysis": [
                {"payment_method": r["payment_method"], "churned": r["churned"], "retained": r["retained"]}
                for r in payment_rows
            ],
        }

    def get_churn_analytics(
        self, source: str = "latest", upload_id: Optional[str] = None, user_id: Optional[str] = None
    ) -> Dict[str, Any]:
        df, resolved_source, resolved_upload_id = self.resolve_workspace_df(
            source=source, upload_id=upload_id, user_id=user_id
        )
        if df is None or len(df) == 0:
            return {
                "source": resolved_source,
                "upload_id": resolved_upload_id,
                "has_actual_labels": False,
                "churn_by_contract": [],
                "churn_by_tenure_group": [],
                "churn_by_payment_method": [],
                "churn_by_internet_service": [],
                "churn_by_charge_range": [],
            }
        work, is_actual = self._with_effective_churn(df)
        return {
            "source": resolved_source,
            "upload_id": resolved_upload_id,
            "has_actual_labels": is_actual,
            "churn_by_contract": self._churn_rate_by(work, "Contract", "contract"),
            "churn_by_tenure_group": self._churn_rate_by(work, self._tenure_group_series(work), "tenure_group"),
            "churn_by_payment_method": self._churn_rate_by(work, "PaymentMethod", "payment_method"),
            "churn_by_internet_service": self._churn_rate_by(work, "InternetService", "internet_service"),
            "churn_by_charge_range": self._churn_rate_by(work, self._charge_range_series(work), "charge_range"),
        }

    def get_customer_segments(
        self,
        group_by: str = "contract",
        source: str = "latest",
        upload_id: Optional[str] = None,
        user_id: Optional[str] = None,
    ) -> Dict[str, Any]:
        df, resolved_source, resolved_upload_id = self.resolve_workspace_df(
            source=source, upload_id=upload_id, user_id=user_id
        )
        if df is None or len(df) == 0:
            return {
                "source": resolved_source,
                "upload_id": resolved_upload_id,
                "has_actual_labels": False,
                "groups": [],
                "high_risk_segments": [],
                "safe_segments": [],
            }

        work, is_actual = self._with_effective_churn(df)
        col_map = {
            "contract": work["Contract"],
            "tenure": self._tenure_group_series(work),
            "internet_service": work["InternetService"],
            "payment_method": work["PaymentMethod"],
        }
        series = col_map.get(group_by, work["Contract"])
        groups = [
            {"label": r["label"], "total": r["count"], "churned": r["churned"], "churn_rate": r["churn_rate"]}
            for r in self._churn_rate_by(work, series, "label")
        ]

        mtm_fiber = work[(work["Contract"] == "Month-to-month") & (work["InternetService"] == "Fiber optic")]
        new_echeck = work[(work["tenure"] < 6) & (work["PaymentMethod"] == "Electronic check")]
        no_tech = work[(work.get("TechSupport", pd.Series(dtype=str)) == "No") & (work["MonthlyCharges"] > 70)] if "TechSupport" in work.columns else work.iloc[0:0]
        two_year = work[work["Contract"] == "Two year"]
        long_tenure = work[work["tenure"] > 48]

        def rate_of(sub: pd.DataFrame) -> float:
            return round(float((sub["_effective_churn"] == "Yes").mean()), 4) if len(sub) > 0 else 0.0

        return {
            "source": resolved_source,
            "upload_id": resolved_upload_id,
            "has_actual_labels": is_actual,
            "groups": groups,
            "high_risk_segments": [
                {"segment": "Month-to-month + Fiber Optic", "churn_rate": rate_of(mtm_fiber), "recommendation": "Contract incentive & fiber price credit"},
                {"segment": "New Subscribers (< 6 mos) + Electronic Check", "churn_rate": rate_of(new_echeck), "recommendation": "Onboarding check-in & auto-pay credit"},
                {"segment": "No Tech Support + High Monthly Bill", "churn_rate": rate_of(no_tech), "recommendation": "Free 3-month TechSupport trial"},
            ],
            "safe_segments": [
                {"segment": "Two-Year Contract", "churn_rate": rate_of(two_year), "recommendation": "Loyalty anniversary perk"},
                {"segment": "Tenure > 48 months", "churn_rate": rate_of(long_tenure), "recommendation": "Premium feature preview"},
            ],
        }
