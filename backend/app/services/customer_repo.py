"""
In-memory dataset repository for Phase 4.

Loads processed demonstration customer data (from telco_churn_processed.csv or telco_churn.csv)
and provides structured customer, analytics, and history queries without fabricating records.
This separation allows full-featured API operation before Supabase PostgreSQL is wired in Phase 5.
"""

from __future__ import annotations

import csv
import logging
from pathlib import Path
from typing import Any, Dict, List, Optional
import pandas as pd

logger = logging.getLogger(__name__)

DATA_CSV_PATH = Path(__file__).resolve().parent.parent.parent / "artifacts" / "telco_churn_processed.csv"
RAW_DATA_PATH = Path(__file__).resolve().parent.parent.parent / "training" / "data" / "telco_churn.csv"


class CustomerRepository:
    _instance: Optional[CustomerRepository] = None

    def __init__(self):
        self._df: Optional[pd.DataFrame] = None
        self._prediction_history: List[Dict[str, Any]] = []
        self._load()

    @classmethod
    def get(cls) -> CustomerRepository:
        if cls._instance is None:
            cls._instance = cls()
        return cls._instance

    def _load(self):
        # Prefer processed dataset with generated customerID if available, else load raw
        path = DATA_CSV_PATH if DATA_CSV_PATH.exists() else RAW_DATA_PATH
        if not path.exists():
            logger.warning("Dataset not found at %s", path)
            self._df = pd.DataFrame()
            return

        df = pd.read_csv(path)
        if "customerID" not in df.columns:
            # Generate deterministic customer IDs for demonstration
            df.insert(0, "customerID", [f"DEMO-{1000 + i}" for i in range(len(df))])

        if "Churn" in df.columns and df["Churn"].dtype != object:
            # map numeric 0/1 to No/Yes for consistent customer presentation
            df["Churn"] = df["Churn"].map({1: "Yes", 0: "No"})

        self._df = df
        logger.info("Customer repository loaded %d demonstration customer records.", len(df))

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
    ) -> Dict[str, Any]:
        if self._df is None or len(self._df) == 0:
            return {"total": 0, "page": page, "page_size": page_size, "total_pages": 0, "items": []}

        filtered = self._df.copy()

        if search:
            s = search.strip().lower()
            filtered = filtered[filtered["customerID"].str.lower().str.contains(s, na=False)]

        if churn_filter and churn_filter in ("Yes", "No"):
            filtered = filtered[filtered["Churn"] == churn_filter]

        if contract_filter:
            filtered = filtered[filtered["Contract"] == contract_filter]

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
        row = match.iloc[0].to_dict()
        return row

    def record_prediction(self, prediction_payload: Dict[str, Any]):
        self._prediction_history.append(prediction_payload)

    def get_prediction_history(self, limit: int = 50) -> List[Dict[str, Any]]:
        return list(reversed(self._prediction_history))[:limit]

    def total_predictions_count(self) -> int:
        return len(self._prediction_history)
