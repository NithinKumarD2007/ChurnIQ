"""
ChurnIQ ML Predictor — singleton model loader.

Loads the trained sklearn pipeline + metadata once at startup.
Provides predict(), predict_bulk(), get_info(), get_metrics(), get_features().
"""

from __future__ import annotations

import json
import logging
import sys
import types
from pathlib import Path
from typing import Any

# Ensure Windows Application Control does not block unused boosting/arrow DLLs during unpickling
hgb = types.ModuleType("sklearn.ensemble._hist_gradient_boosting.gradient_boosting")
hgb.HistGradientBoostingClassifier = None
hgb.HistGradientBoostingRegressor = None
sys.modules.setdefault("sklearn.ensemble._hist_gradient_boosting", types.ModuleType("sklearn.ensemble._hist_gradient_boosting"))
sys.modules.setdefault("sklearn.ensemble._hist_gradient_boosting.gradient_boosting", hgb)

gb_ext = types.ModuleType("sklearn.ensemble._gradient_boosting")
gb_ext._random_sample_mask = None
gb_ext.predict_stage = None
gb_ext.predict_stages = None
sys.modules.setdefault("sklearn.ensemble._gradient_boosting", gb_ext)

if "pyarrow" not in sys.modules:
    _pa = types.ModuleType("pyarrow")
    _pa.__version__ = "0.0.0"
    _pa.Table = type("_DummyTable", (), {})
    _pa.RecordBatch = type("_DummyRecordBatch", (), {})
    _pa.Array = type("_DummyArray", (), {})
    _pa.ChunkedArray = type("_DummyChunkedArray", (), {})
    sys.modules["pyarrow"] = _pa

import joblib
import numpy as np
import pandas as pd

logger = logging.getLogger(__name__)

ARTIFACTS_DIR = Path(__file__).resolve().parent.parent.parent / "artifacts"
PIPELINE_PATH = ARTIFACTS_DIR / "churn_pipeline_v1.joblib"
METADATA_PATH = ARTIFACTS_DIR / "churn_metadata_v1.json"

# Risk thresholds (can be overridden via config)
HIGH_RISK_THRESHOLD = 0.65
MEDIUM_RISK_THRESHOLD = 0.35

NUMERIC_FEATURES = ["tenure", "MonthlyCharges", "TotalCharges"]
CATEGORICAL_FEATURES = [
    "gender", "SeniorCitizen", "Partner", "Dependents", "PhoneService",
    "MultipleLines", "InternetService", "OnlineSecurity", "OnlineBackup",
    "DeviceProtection", "TechSupport", "StreamingTV", "StreamingMovies",
    "Contract", "PaperlessBilling", "PaymentMethod",
]
ALL_FEATURES = NUMERIC_FEATURES + CATEGORICAL_FEATURES


def _classify_risk(prob: float) -> str:
    if prob >= HIGH_RISK_THRESHOLD:
        return "High"
    elif prob >= MEDIUM_RISK_THRESHOLD:
        return "Medium"
    return "Low"


def _build_risk_factors(features: dict, prob: float) -> list[dict]:
    """
    Rule-based feature attribution — returns top factors that increase churn risk.
    This is fast and transparent without needing SHAP.
    """
    factors = []

    if features.get("Contract") == "Month-to-month":
        factors.append({"factor": "Month-to-month contract", "impact": "high",
                        "description": "Customers without long-term contracts churn ~3× more."})
    elif features.get("Contract") == "One year":
        factors.append({"factor": "One-year contract", "impact": "medium",
                        "description": "Annual contracts reduce churn but less than two-year."})

    if features.get("InternetService") == "Fiber optic":
        factors.append({"factor": "Fiber optic internet", "impact": "high",
                        "description": "Fiber customers often churn due to price sensitivity."})

    if features.get("PaymentMethod") == "Electronic check":
        factors.append({"factor": "Electronic check payment", "impact": "medium",
                        "description": "Electronic check payers have higher churn rates."})

    tenure = features.get("tenure", 24)
    if tenure < 6:
        factors.append({"factor": f"Very short tenure ({tenure} months)", "impact": "high",
                        "description": "New customers in first 6 months are highest churn risk."})
    elif tenure < 12:
        factors.append({"factor": f"Short tenure ({tenure} months)", "impact": "medium",
                        "description": "Customers under 12 months have elevated churn risk."})

    monthly = features.get("MonthlyCharges", 50)
    if monthly > 80:
        factors.append({"factor": f"High monthly charge (${monthly:.0f})", "impact": "high",
                        "description": "High-spend customers are more price-sensitive."})
    elif monthly > 60:
        factors.append({"factor": f"Above-average monthly charge (${monthly:.0f})", "impact": "medium",
                        "description": "Charges above market average may push customers away."})

    if features.get("TechSupport") == "No" and features.get("InternetService") != "No":
        factors.append({"factor": "No tech support", "impact": "medium",
                        "description": "Without tech support, issues escalate to churn."})

    if features.get("OnlineSecurity") == "No" and features.get("InternetService") != "No":
        factors.append({"factor": "No online security", "impact": "low",
                        "description": "Security services improve satisfaction and retention."})

    if features.get("SeniorCitizen") == "Yes":
        factors.append({"factor": "Senior customer", "impact": "low",
                        "description": "Senior customers have slightly higher churn propensity."})

    # Sort by impact
    order = {"high": 0, "medium": 1, "low": 2}
    factors.sort(key=lambda x: order.get(x["impact"], 3))

    return factors[:5]  # top 5


def _build_recommendations(features: dict, risk_level: str) -> list[str]:
    """Generate actionable retention recommendations based on customer profile."""
    recs = []

    if features.get("Contract") == "Month-to-month":
        recs.append("Offer a discounted upgrade to a 1- or 2-year contract to lock in retention.")

    if features.get("InternetService") == "Fiber optic" and risk_level in ("High", "Medium"):
        recs.append("Offer a loyalty discount on fiber internet (10–15%) for the next 6 months.")

    tenure = features.get("tenure", 24)
    if tenure < 12:
        recs.append("Enroll in an onboarding loyalty program with milestone rewards at 3, 6, and 12 months.")

    if features.get("TechSupport") == "No" and features.get("InternetService") != "No":
        recs.append("Offer a complimentary 3-month TechSupport trial to demonstrate its value.")

    if features.get("OnlineSecurity") == "No" and features.get("InternetService") != "No":
        recs.append("Provide a free 1-month OnlineSecurity trial — security improvements reduce churn.")

    if features.get("PaymentMethod") == "Electronic check":
        recs.append("Incentivize switching to automatic bank transfer or credit card with a one-time bill credit.")

    if features.get("Partner") == "No" and features.get("Dependents") == "No":
        recs.append("Recommend a family or partner bundle plan to increase perceived value.")

    if risk_level == "High":
        recs.insert(0, "🔴 Priority: Assign to retention team for immediate outreach within 24 hours.")
    elif risk_level == "Medium":
        recs.insert(0, "🟡 Schedule a proactive check-in call within 7 days.")

    if not recs:
        recs.append("Continue current service experience — this customer is at low churn risk.")

    return recs[:5]


class ChurnPredictor:
    """Singleton predictor. Load once at startup."""

    _instance: "ChurnPredictor | None" = None

    def __init__(self):
        self._pipeline = None
        self._metadata: dict[str, Any] = {}
        self._loaded = False

    @classmethod
    def get(cls) -> "ChurnPredictor":
        if cls._instance is None:
            cls._instance = cls()
            cls._instance._load()
        return cls._instance

    def _load(self):
        if not PIPELINE_PATH.exists():
            logger.warning("Model artifact not found at %s. Run training/train.py first.", PIPELINE_PATH)
            self._loaded = False
            return

        logger.info("Loading model from %s", PIPELINE_PATH)
        self._pipeline = joblib.load(PIPELINE_PATH)

        if METADATA_PATH.exists():
            with open(METADATA_PATH) as f:
                self._metadata = json.load(f)

        self._loaded = True
        logger.info("Model loaded. Version: %s", self._metadata.get("version", "unknown"))

    @property
    def is_ready(self) -> bool:
        return self._loaded and self._pipeline is not None

    def _features_to_df(self, features: dict) -> pd.DataFrame:
        return pd.DataFrame([{k: features[k] for k in ALL_FEATURES if k in features}])

    def predict(self, features: dict) -> dict:
        if not self.is_ready:
            raise RuntimeError("Model not loaded. Run training/train.py first.")

        df = self._features_to_df(features)
        prob = float(self._pipeline.predict_proba(df)[0, 1])
        pred = prob >= 0.5
        risk_level = _classify_risk(prob)

        return {
            "churn_probability": round(prob, 4),
            "churn_prediction": pred,
            "risk_level": risk_level,
            "risk_score": round(prob * 100, 1),
            "top_risk_factors": _build_risk_factors(features, prob),
            "retention_recommendations": _build_recommendations(features, risk_level),
            "model_version": self._metadata.get("version", "1.0.0"),
        }

    def predict_bulk(self, records: list[dict]) -> list[dict]:
        if not self.is_ready:
            raise RuntimeError("Model not loaded. Run training/train.py first.")

        df = pd.DataFrame([{k: r[k] for k in ALL_FEATURES if k in r} for r in records])
        probs = self._pipeline.predict_proba(df)[:, 1]

        results = []
        for i, (record, prob) in enumerate(zip(records, probs)):
            prob = float(prob)
            risk_level = _classify_risk(prob)
            results.append({
                "customerID": record.get("customerID"),
                "churn_probability": round(prob, 4),
                "churn_prediction": prob >= 0.5,
                "risk_level": risk_level,
                "risk_score": round(prob * 100, 1),
                "tenure": record.get("tenure"),
                "MonthlyCharges": record.get("MonthlyCharges"),
                "Contract": record.get("Contract"),
                "InternetService": record.get("InternetService"),
            })
        return results

    def get_info(self) -> dict:
        if not self.is_ready:
            return {"status": "not_ready", "message": "Model artifact not found. Run training/train.py."}
        m = self._metadata
        dataset = m.get("dataset", {})
        features_meta = m.get("features", {})
        num_features = len(features_meta.get("numeric", [])) + len(features_meta.get("categorical", []))
        return {
            "status": "ready",
            "model_name": m.get("model_name"),
            "version": m.get("version"),
            "trained_at": m.get("trained_at"),
            "algorithm": m.get("algorithm") or m.get("hyperparameters", {}).get("algorithm", "Random Forest"),
            "dataset": dataset,
            "hyperparameters": m.get("hyperparameters", {}),
            "training_dataset": dataset.get("source"),
            "training_records": dataset.get("train_rows"),
            "num_features": num_features or len(ALL_FEATURES),
            "threshold": 0.50,
        }

    def get_metrics(self) -> dict:
        if not self.is_ready:
            return {}
        metrics = dict(self._metadata.get("test_metrics", {}))
        candidates = self._metadata.get("candidates_comparison", {})
        comparison = []
        for name, data in candidates.items():
            tm = data.get("test_metrics", {})
            comparison.append({
                "model_name": name,
                "roc_auc": tm.get("roc_auc", 0.0),
                "f1": tm.get("f1_score", 0.0),
                "recall": tm.get("recall", 0.0),
                "precision": tm.get("precision", 0.0),
                "accuracy": tm.get("accuracy", 0.0),
            })
        metrics["model_name"] = self._metadata.get("algorithm", "Random Forest")
        metrics["model_comparison"] = comparison
        return metrics

    def get_features(self) -> list[dict]:
        if not self.is_ready:
            return []
        return self._metadata.get("top_features", [])

    def get_cv_results(self) -> dict:
        if not self.is_ready:
            return {}
        return self._metadata.get("cv_results", {})
