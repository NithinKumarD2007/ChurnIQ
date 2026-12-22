"""
Customer and Prediction Data Repository.

Operates with hybrid support:
1. Supabase PostgreSQL persistence (when SUPABASE_URL & DATABASE_URL are configured).
2. Local persistent store loaded from telco_churn_processed.csv with user-isolated prediction tracking.
"""

from __future__ import annotations

import csv
import json
import logging
import sys
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional

import types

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
        self._sb_customers_cache: Optional[pd.DataFrame] = None
        self._load()

    @classmethod
    def get(cls) -> CustomerRepository:
        if cls._instance is None:
            cls._instance = cls()
        return cls._instance

    def _load(self):
        path = DATA_CSV_PATH if DATA_CSV_PATH.exists() else RAW_DATA_PATH
        if not path.exists():
            logger.warning("Dataset not found at %s", path)
            self._df = pd.DataFrame()
            return

        df = pd.read_csv(path)
        if "customerID" not in df.columns:
            df.insert(0, "customerID", [f"DEMO-{1000 + i}" for i in range(len(df))])

        if "Churn" in df.columns and df["Churn"].dtype != object:
            df["Churn"] = df["Churn"].map({1: "Yes", 0: "No"})

        self._df = df
        logger.info("Customer repository loaded %d demonstration records.", len(df))

    def _map_feature_row_to_supabase_customer(
        self, record: Dict[str, Any], customer_id: Optional[str] = None
    ) -> Optional[Dict[str, Any]]:
        cid = (customer_id or record.get("customerID") or record.get("customer_id") or "").strip()
        if not cid:
            return None
        sc = str(record.get("SeniorCitizen", "No")).strip()
        sc_norm = "Yes" if sc in ("1", "true", "True", "yes", "Yes") else "No"
        churn_val = record.get("Churn")
        churn_norm = churn_val if churn_val in ("Yes", "No") else None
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
            "Churn": row.get("churn") or "No",
        }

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

    def upsert_customers_bulk(self, records: List[Dict[str, Any]], max_rows: int = 500) -> int:
        """Batch-persist scored CSV customer rows into Supabase public.customers."""
        rows = []
        seen_ids = set()
        for r in records[:max_rows]:
            mapped = self._map_feature_row_to_supabase_customer(r)
            if mapped and mapped["customer_id"] not in seen_ids:
                seen_ids.add(mapped["customer_id"])
                rows.append(mapped)
        if not rows:
            return 0
        headers = self._supabase_headers(prefer="resolution=merge-duplicates,return=minimal")
        if not headers:
            return 0
        req = urllib.request.Request(
            self._supabase_url("customers?on_conflict=customer_id"),
            data=json.dumps(rows).encode("utf-8"),
            headers=headers,
            method="POST",
        )
        try:
            with urllib.request.urlopen(req, timeout=12):
                self._sb_customers_cache = None
                return len(rows)
        except Exception as exc:
            logger.warning("Supabase bulk customer upsert failed: %s", exc)
            return 0

    def _get_active_df(self) -> pd.DataFrame:
        """Return live Supabase customers DataFrame when populated; fallback to local CSV."""
        if self._sb_customers_cache is not None and len(self._sb_customers_cache) > 0:
            return self._sb_customers_cache
        sb_rows = self._fetch_from_supabase("customers?select=*&order=created_at.desc&limit=1000")
        if sb_rows is not None and len(sb_rows) > 0:
            df = pd.DataFrame([self._map_supabase_customer_to_telco(r) for r in sb_rows])
            self._sb_customers_cache = df
            return df
        return self._df if self._df is not None else pd.DataFrame()

    @property
    def total_count(self) -> int:
        df = self._get_active_df()
        return len(df) if df is not None else 0

    @property
    def historical_churn_rate(self) -> float:
        df = self._get_active_df()
        if df is None or len(df) == 0 or "Churn" not in df.columns:
            return 0.2654
        return round(float((df["Churn"] == "Yes").mean()), 4)

    def list_customers(
        self,
        page: int = 1,
        page_size: int = 10,
        search: Optional[str] = None,
        churn_filter: Optional[str] = None,
        contract_filter: Optional[str] = None,
        sort_by: Optional[str] = None,
        sort_order: str = "desc",
    ) -> Dict[str, Any]:
        df = self._get_active_df()
        if df is None or len(df) == 0:
            return {"total": 0, "page": page, "page_size": page_size, "total_pages": 0, "items": []}

        filtered = df.copy()

        if search:
            s = search.strip().lower()
            filtered = filtered[filtered["customerID"].str.lower().str.contains(s, na=False)]

        if churn_filter:
            normalized = churn_filter.strip().lower()
            if normalized in ("yes", "churned", "1", "true"):
                filtered = filtered[filtered["Churn"] == "Yes"]
            elif normalized in ("no", "retained", "0", "false"):
                filtered = filtered[filtered["Churn"] == "No"]

        if contract_filter:
            filtered = filtered[filtered["Contract"] == contract_filter]

        sort_col_map = {
            "tenure": "tenure",
            "monthly_charges": "MonthlyCharges",
            "MonthlyCharges": "MonthlyCharges",
            "total_charges": "TotalCharges",
            "TotalCharges": "TotalCharges",
        }
        col = sort_col_map.get(sort_by or "")
        if col and col in filtered.columns:
            filtered = filtered.sort_values(by=col, ascending=(sort_order == "asc"))

        total = len(filtered)
        total_pages = max(1, (total + page_size - 1) // page_size)
        start = (page - 1) * page_size
        end = start + page_size

        rows = filtered.iloc[start:end].to_dict(orient="records")
        return {
            "total": total,
            "page": page,
            "page_size": page_size,
            "total_pages": total_pages,
            "items": rows,
        }

    def get_customer(self, customer_id: str) -> Optional[Dict[str, Any]]:
        df = self._get_active_df()
        if df is None or len(df) == 0:
            return None
        match = df[df["customerID"] == customer_id]
        if match.empty:
            return None
        return match.iloc[0].to_dict()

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
            with urllib.request.urlopen(req, timeout=8) as resp:
                if returning:
                    body = resp.read().decode("utf-8", errors="replace")
                    return json.loads(body) if body else None
                return True
        except urllib.error.HTTPError as exc:
            err_body = exc.read().decode("utf-8", errors="replace")
            # Retry without customer_id if FK to public.customers rejects a custom/demo ID
            if (
                table == "predictions"
                and exc.code in (400, 409)
                and "23503" in err_body
                and isinstance(row, dict)
                and row.get("customer_id") is not None
            ):
                retry_row = dict(row)
                retry_row["customer_id"] = None
                return self._persist_to_supabase(table, retry_row, returning=returning)
            logger.warning(
                "Supabase persistence to '%s' failed (HTTP %s): %s",
                table,
                exc.code,
                err_body[:200],
            )
            return None
        except Exception as exc:
            logger.warning("Supabase persistence to '%s' failed (falling back to local store): %s", table, exc)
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
            with urllib.request.urlopen(req, timeout=8) as resp:
                body = resp.read().decode("utf-8", errors="replace")
                return json.loads(body) if body else []
        except Exception as exc:
            logger.warning("Supabase read from '%s' failed (falling back to local store): %s", query_path, exc)
            return None

    def _normalize_prediction_row(self, row: Dict[str, Any]) -> Dict[str, Any]:
        risk = row.get("risk_level") or row.get("risk_category")
        source = row.get("prediction_type") or row.get("prediction_source") or "single"
        return {
            "id": str(row.get("id", "")),
            "user_id": row.get("user_id"),
            "customer_id": row.get("customer_id"),
            "bulk_upload_id": row.get("bulk_upload_id"),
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
        user_id: Optional[str] = None,
        bulk_upload_id: Optional[str] = None,
        model_version: str = "1.0.0",
        max_rows: int = 500,
    ) -> int:
        """Persist individual bulk CSV prediction rows so they appear in Prediction History."""
        rows_to_persist = bulk_results[:max_rows]
        supabase_batch = []
        now_iso = datetime.now(timezone.utc).isoformat()

        for r in rows_to_persist:
            cid = r.get("customerID") or r.get("customer_id")
            risk = r.get("risk_level", "Low")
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
            supabase_batch.append({
                "user_id": user_id,
                "customer_id": None,  # Avoid FK failure if CSV contains custom IDs not in public.customers
                "bulk_upload_id": bulk_upload_id,
                "prediction_type": "bulk",
                "churn_probability": r.get("churn_probability", 0.0),
                "churn_prediction": bool(r.get("churn_prediction", False)),
                "risk_level": risk,
                "risk_score": r.get("risk_score", 0.0),
                "top_risk_factors": [],
                "retention_recommendations": [],
                "model_version": model_version,
            })

        if supabase_batch:
            self._persist_to_supabase("predictions", supabase_batch, returning=False)
        return len(rows_to_persist)

    def get_prediction_history(self, user_id: Optional[str] = None, limit: int = 50) -> List[Dict[str, Any]]:
        """Return predictions from Supabase PostgreSQL (filtered by user_id), with local fallback."""
        params = [f"select=*", f"order=created_at.desc", f"limit={int(limit)}"]
        if user_id:
            params.append(f"user_id=eq.{urllib.parse.quote(user_id, safe='')}")
        sb_rows = self._fetch_from_supabase(f"predictions?{'&'.join(params)}")
        if sb_rows is not None and len(sb_rows) > 0:
            return [self._normalize_prediction_row(r) for r in sb_rows]

        if user_id:
            user_preds = [p for p in self._predictions if p.get("user_id") == user_id]
        else:
            user_preds = self._predictions
        return list(reversed(user_preds))[:limit]

    def record_bulk_upload(self, bulk_payload: Dict[str, Any], user_id: Optional[str] = None):
        """Persist bulk upload job linked to authenticated user."""
        record = dict(bulk_payload)
        record["user_id"] = user_id
        record["id"] = f"bulk-{len(self._bulk_uploads) + 1}"
        record["created_at"] = datetime.now(timezone.utc).isoformat()
        self._bulk_uploads.append(record)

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
        if isinstance(inserted, list) and inserted:
            record["supabase_id"] = inserted[0].get("id")
        return record

    def list_bulk_uploads(self, user_id: Optional[str] = None) -> List[Dict[str, Any]]:
        if user_id:
            return [b for b in self._bulk_uploads if b.get("user_id") == user_id]
        return list(self._bulk_uploads)

    def total_predictions_count(self) -> int:
        return len(self._predictions)

    def get_customer_predictions(self, customer_id: str, user_id: Optional[str] = None) -> List[Dict[str, Any]]:
        preds = [
            p for p in self._predictions
            if p.get("customer_id") == customer_id and (user_id is None or p.get("user_id") == user_id)
        ]
        return list(reversed(preds))

    def get_prediction_by_id(self, prediction_id: str, user_id: Optional[str] = None) -> Optional[Dict[str, Any]]:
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
        grouped = df.groupby(group_col, observed=False)
        rows = []
        for cat, grp in grouped:
            total = len(grp)
            if total == 0:
                continue
            churned = int((grp["Churn"] == "Yes").sum())
            rate_pct = round((churned / total) * 100, 1)
            rows.append({
                key_name: str(cat),
                "churn_rate": rate_pct,
                "count": total,
                "churned": churned,
                "retained": total - churned,
            })
        return rows

    def get_dashboard_analytics(self) -> Dict[str, Any]:
        df = self._get_active_df()
        if df is None or len(df) == 0:
            return {
                "monthly_charges_comparison": [],
                "contract_analysis": [],
                "tenure_analysis": [],
                "payment_method_analysis": [],
            }

        retained_avg = float(df.loc[df["Churn"] == "No", "MonthlyCharges"].mean() or 0.0)
        churned_avg = float(df.loc[df["Churn"] == "Yes", "MonthlyCharges"].mean() or 0.0)
        monthly_charges_comparison = [
            {"group": "Retained", "avg_monthly_charges": round(retained_avg, 2)},
            {"group": "Churned", "avg_monthly_charges": round(churned_avg, 2)},
        ]

        contract_rows = self._churn_rate_by(df, "Contract", "contract")
        tenure_rows = self._churn_rate_by(df, self._tenure_group_series(df), "tenure_group")
        payment_rows = self._churn_rate_by(df, "PaymentMethod", "payment_method")

        return {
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

    def get_churn_analytics(self) -> Dict[str, Any]:
        df = self._get_active_df()
        if df is None or len(df) == 0:
            return {
                "churn_by_contract": [],
                "churn_by_tenure_group": [],
                "churn_by_payment_method": [],
                "churn_by_internet_service": [],
                "churn_by_charge_range": [],
            }
        return {
            "churn_by_contract": self._churn_rate_by(df, "Contract", "contract"),
            "churn_by_tenure_group": self._churn_rate_by(df, self._tenure_group_series(df), "tenure_group"),
            "churn_by_payment_method": self._churn_rate_by(df, "PaymentMethod", "payment_method"),
            "churn_by_internet_service": self._churn_rate_by(df, "InternetService", "internet_service"),
            "churn_by_charge_range": self._churn_rate_by(df, self._charge_range_series(df), "charge_range"),
        }

    def get_customer_segments(self, group_by: str = "contract") -> Dict[str, Any]:
        df = self._get_active_df()
        if df is None or len(df) == 0:
            return {"groups": [], "high_risk_segments": [], "safe_segments": []}

        col_map = {
            "contract": df["Contract"],
            "tenure": self._tenure_group_series(df),
            "internet_service": df["InternetService"],
            "payment_method": df["PaymentMethod"],
        }
        series = col_map.get(group_by, df["Contract"])
        groups = [
            {"label": r["label"], "total": r["count"], "churned": r["churned"], "churn_rate": r["churn_rate"]}
            for r in self._churn_rate_by(df, series, "label")
        ]

        # Compute real high-risk and safe segment rates from the dataset
        mtm_fiber = df[(df["Contract"] == "Month-to-month") & (df["InternetService"] == "Fiber optic")]
        new_echeck = df[(df["tenure"] < 6) & (df["PaymentMethod"] == "Electronic check")]
        no_tech = df[(df["TechSupport"] == "No") & (df["MonthlyCharges"] > 70)]
        two_year = df[df["Contract"] == "Two year"]
        long_tenure = df[df["tenure"] > 48]

        def rate_of(sub: pd.DataFrame) -> float:
            return round(float((sub["Churn"] == "Yes").mean()), 4) if len(sub) > 0 else 0.0

        return {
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
