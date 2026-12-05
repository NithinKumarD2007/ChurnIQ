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

    @property
    def total_count(self) -> int:
        return len(self._df) if self._df is not None else 0

    @property
    def historical_churn_rate(self) -> float:
        if self._df is None or len(self._df) == 0 or "Churn" not in self._df.columns:
            return 0.2654
        return round(float((self._df["Churn"] == "Yes").mean()), 4)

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
        if self._df is None or len(self._df) == 0:
            return {"total": 0, "page": page, "page_size": page_size, "total_pages": 0, "items": []}

        filtered = self._df.copy()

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
        if self._df is None or len(self._df) == 0:
            return None
        match = self._df[self._df["customerID"] == customer_id]
        if match.empty:
            return None
        return match.iloc[0].to_dict()

    def _persist_to_supabase(self, table: str, row: Dict[str, Any]) -> None:
        """Persist a record to Supabase PostgREST when configured."""
        settings = get_settings()
        if not settings.is_supabase_configured or not settings.supabase_service_role_key:
            return
        if "your-supabase" in settings.supabase_service_role_key:
            return

        url = f"{settings.supabase_url.rstrip('/')}/rest/v1/{table}"
        req = urllib.request.Request(
            url,
            data=json.dumps(row).encode("utf-8"),
            headers={
                "Content-Type": "application/json",
                "apikey": settings.supabase_service_role_key,
                "Authorization": f"Bearer {settings.supabase_service_role_key}",
                "Prefer": "return=minimal",
            },
            method="POST",
        )
        try:
            with urllib.request.urlopen(req, timeout=5):
                pass
        except Exception as exc:
            logger.warning("Supabase persistence to '%s' failed (falling back to local store): %s", table, exc)

    def record_prediction(self, prediction_payload: Dict[str, Any], user_id: Optional[str] = None):
        """Persist prediction outcome with user association for RLS user isolation."""
        record = dict(prediction_payload)
        record["user_id"] = user_id
        record["id"] = f"pred-{len(self._predictions) + 1}"
        record["created_at"] = datetime.now(timezone.utc).isoformat()
        self._predictions.append(record)

        pred_data = record.get("prediction", {})
        self._persist_to_supabase(
            "predictions",
            {
                "user_id": user_id,
                "customer_id": record.get("customer_id"),
                "prediction_type": "single",
                "churn_probability": record.get("churn_probability", pred_data.get("churn_probability", 0.0)),
                "churn_prediction": pred_data.get("churn_prediction", False),
                "risk_level": record.get("risk_level", pred_data.get("risk_level", "Low")),
                "risk_score": pred_data.get("risk_score", 0.0),
                "top_risk_factors": pred_data.get("top_risk_factors", []),
                "retention_recommendations": pred_data.get("retention_recommendations", []),
                "model_version": pred_data.get("model_version", "v1"),
            },
        )
        return record

    def get_prediction_history(self, user_id: Optional[str] = None, limit: int = 50) -> List[Dict[str, Any]]:
        """Return predictions filtered by user_id to enforce user-specific history isolation."""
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

        self._persist_to_supabase(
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
        )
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
        if self._df is None or len(self._df) == 0:
            return {
                "monthly_charges_comparison": [],
                "contract_analysis": [],
                "tenure_analysis": [],
                "payment_method_analysis": [],
            }

        df = self._df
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
        if self._df is None or len(self._df) == 0:
            return {
                "churn_by_contract": [],
                "churn_by_tenure_group": [],
                "churn_by_payment_method": [],
                "churn_by_internet_service": [],
                "churn_by_charge_range": [],
            }
        df = self._df
        return {
            "churn_by_contract": self._churn_rate_by(df, "Contract", "contract"),
            "churn_by_tenure_group": self._churn_rate_by(df, self._tenure_group_series(df), "tenure_group"),
            "churn_by_payment_method": self._churn_rate_by(df, "PaymentMethod", "payment_method"),
            "churn_by_internet_service": self._churn_rate_by(df, "InternetService", "internet_service"),
            "churn_by_charge_range": self._churn_rate_by(df, self._charge_range_series(df), "charge_range"),
        }

    def get_customer_segments(self, group_by: str = "contract") -> Dict[str, Any]:
        if self._df is None or len(self._df) == 0:
            return {"groups": [], "high_risk_segments": [], "safe_segments": []}

        df = self._df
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
