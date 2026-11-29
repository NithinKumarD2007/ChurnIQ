"""
ChurnIQ — Phase 3: ML Training & Model Selection Pipeline
IBM Telco Customer Churn dataset

Evaluates Logistic Regression and Random Forest models on stratified train/test split.
Selects the model with highest validation ROC-AUC, fits the final pipeline, and saves:
  - backend/artifacts/churn_pipeline_v1.joblib
  - backend/artifacts/churn_metadata_v1.json
  - backend/artifacts/telco_churn_processed.csv
"""

import json
import os
import sys
import types
from datetime import datetime, timezone
from pathlib import Path

# Stub out sklearn.ensemble's unused _hist_gradient_boosting sub-package
# to prevent the Windows Application Control policy from tripping on _binning.pyd
hgb = types.ModuleType("sklearn.ensemble._hist_gradient_boosting.gradient_boosting")
hgb.HistGradientBoostingClassifier = None
hgb.HistGradientBoostingRegressor = None
sys.modules["sklearn.ensemble._hist_gradient_boosting"] = types.ModuleType("sklearn.ensemble._hist_gradient_boosting")
sys.modules["sklearn.ensemble._hist_gradient_boosting.gradient_boosting"] = hgb

import joblib
import numpy as np
import pandas as pd
from sklearn.compose import ColumnTransformer
from sklearn.ensemble import RandomForestClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import (
    accuracy_score,
    classification_report,
    confusion_matrix,
    f1_score,
    precision_score,
    recall_score,
    roc_auc_score,
)
from sklearn.model_selection import StratifiedKFold, cross_val_score, train_test_split
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder, StandardScaler

# ── Paths ──────────────────────────────────────────────────────────────────────
ROOT = Path(__file__).resolve().parent.parent
DATA_PATH = ROOT / "training" / "data" / "telco_churn.csv"
ARTIFACTS_DIR = ROOT / "artifacts"
ARTIFACTS_DIR.mkdir(exist_ok=True)

PIPELINE_PATH = ARTIFACTS_DIR / "churn_pipeline_v1.joblib"
METADATA_PATH = ARTIFACTS_DIR / "churn_metadata_v1.json"
PROCESSED_PATH = ARTIFACTS_DIR / "telco_churn_processed.csv"

RANDOM_STATE = 42
TEST_SIZE = 0.20

NUMERIC_FEATURES = ["tenure", "MonthlyCharges", "TotalCharges"]

CATEGORICAL_FEATURES = [
    "gender",
    "SeniorCitizen",
    "Partner",
    "Dependents",
    "PhoneService",
    "MultipleLines",
    "InternetService",
    "OnlineSecurity",
    "OnlineBackup",
    "DeviceProtection",
    "TechSupport",
    "StreamingTV",
    "StreamingMovies",
    "Contract",
    "PaperlessBilling",
    "PaymentMethod",
]

TARGET = "Churn"


def load_and_clean(path: Path) -> pd.DataFrame:
    df = pd.read_csv(path)
    print(f"Loaded {len(df)} rows, {len(df.columns)} columns from {path.name}")

    if "customerID" in df.columns:
        df = df.drop(columns=["customerID"])

    # TotalCharges contains blank spaces for tenure=0 customers
    df["TotalCharges"] = pd.to_numeric(df["TotalCharges"], errors="coerce")
    mask = df["TotalCharges"].isna()
    df.loc[mask, "TotalCharges"] = df.loc[mask, "tenure"] * df.loc[mask, "MonthlyCharges"]

    df["SeniorCitizen"] = df["SeniorCitizen"].map({0: "No", 1: "Yes", "0": "No", "1": "Yes", "No": "No", "Yes": "Yes"})

    df[TARGET] = df[TARGET].map({"Yes": 1, "No": 0})
    df = df.dropna()

    return df


def create_preprocessor() -> ColumnTransformer:
    numeric_transformer = Pipeline([
        ("scaler", StandardScaler()),
    ])

    categorical_transformer = Pipeline([
        ("ohe", OneHotEncoder(handle_unknown="ignore", sparse_output=False)),
    ])

    return ColumnTransformer([
        ("num", numeric_transformer, NUMERIC_FEATURES),
        ("cat", categorical_transformer, CATEGORICAL_FEATURES),
    ], remainder="drop")


def evaluate_model(pipeline: Pipeline, X_test: pd.DataFrame, y_test: pd.Series) -> dict:
    y_pred = pipeline.predict(X_test)
    y_prob = pipeline.predict_proba(X_test)[:, 1]

    cm = confusion_matrix(y_test, y_pred)
    tn, fp, fn, tp = cm.ravel()

    report = classification_report(y_test, y_pred, target_names=["Retained", "Churned"], output_dict=True)

    return {
        "accuracy": round(float(accuracy_score(y_test, y_pred)), 4),
        "precision": round(float(precision_score(y_test, y_pred)), 4),
        "recall": round(float(recall_score(y_test, y_pred)), 4),
        "f1_score": round(float(f1_score(y_test, y_pred)), 4),
        "roc_auc": round(float(roc_auc_score(y_test, y_prob)), 4),
        "confusion_matrix": {
            "tn": int(tn), "fp": int(fp), "fn": int(fn), "tp": int(tp),
        },
        "classification_report": report,
        "test_set_size": int(len(y_test)),
        "churn_rate_test": round(float(y_test.mean()), 4),
    }


def get_feature_names(pipeline: Pipeline) -> list[str]:
    preprocessor = pipeline.named_steps["preprocessor"]
    ohe = preprocessor.named_transformers_["cat"].named_steps["ohe"]
    cat_names = list(ohe.get_feature_names_out(CATEGORICAL_FEATURES))
    return NUMERIC_FEATURES + cat_names


def get_feature_importances(pipeline: Pipeline, model_type: str) -> list[dict]:
    names = get_feature_names(pipeline)
    clf = pipeline.named_steps["classifier"]

    if hasattr(clf, "feature_importances_"):
        weights = clf.feature_importances_
    elif hasattr(clf, "coef_"):
        weights = np.abs(clf.coef_[0])
    else:
        return []

    pairs = sorted(zip(names, weights), key=lambda x: x[1], reverse=True)
    return [{"feature": n, "importance": round(float(v), 6)} for n, v in pairs[:20]]


def main():
    print("=" * 60)
    print("ChurnIQ — ML Training & Model Selection")
    print("=" * 60)

    if not DATA_PATH.exists():
        print(f"ERROR: Dataset not found at {DATA_PATH}")
        sys.exit(1)

    df = load_and_clean(DATA_PATH)
    df.to_csv(PROCESSED_PATH, index=False)
    print(f"Cleaned dataset saved to: {PROCESSED_PATH}")

    X = df[NUMERIC_FEATURES + CATEGORICAL_FEATURES]
    y = df[TARGET]

    churn_rate = round(float(y.mean()), 4)
    print(f"Total Records: {len(df)} | Overall Churn Rate: {churn_rate:.2%}")

    # Stratified split to prevent leakage and preserve class distribution
    X_train, X_test, y_train, y_test = train_test_split(
        X, y, test_size=TEST_SIZE, random_state=RANDOM_STATE, stratify=y
    )
    print(f"Train size: {len(X_train)} | Test size: {len(X_test)}")

    cv = StratifiedKFold(n_splits=5, shuffle=True, random_state=RANDOM_STATE)

    # 1. Candidate: Logistic Regression
    lr_pipe = Pipeline([
        ("preprocessor", create_preprocessor()),
        ("classifier", LogisticRegression(max_iter=1000, random_state=RANDOM_STATE, class_weight="balanced"))
    ])
    print("\nEvaluating Candidate 1: Logistic Regression...")
    lr_cv_scores = cross_val_score(lr_pipe, X_train, y_train, cv=cv, scoring="roc_auc")
    lr_pipe.fit(X_train, y_train)
    lr_metrics = evaluate_model(lr_pipe, X_test, y_test)
    print(f"  CV ROC-AUC : {lr_cv_scores.mean():.4f} (+/- {lr_cv_scores.std():.4f})")
    print(f"  Test ROC-AUC: {lr_metrics['roc_auc']:.4f} | Recall: {lr_metrics['recall']:.4f} | F1: {lr_metrics['f1_score']:.4f}")

    # 2. Candidate: Random Forest Classifier
    rf_pipe = Pipeline([
        ("preprocessor", create_preprocessor()),
        ("classifier", RandomForestClassifier(
            n_estimators=100,
            max_depth=8,
            min_samples_split=10,
            min_samples_leaf=4,
            random_state=RANDOM_STATE,
            class_weight="balanced"
        ))
    ])
    print("\nEvaluating Candidate 2: Random Forest...")
    rf_cv_scores = cross_val_score(rf_pipe, X_train, y_train, cv=cv, scoring="roc_auc")
    rf_pipe.fit(X_train, y_train)
    rf_metrics = evaluate_model(rf_pipe, X_test, y_test)
    print(f"  CV ROC-AUC : {rf_cv_scores.mean():.4f} (+/- {rf_cv_scores.std():.4f})")
    print(f"  Test ROC-AUC: {rf_metrics['roc_auc']:.4f} | Recall: {rf_metrics['recall']:.4f} | F1: {rf_metrics['f1_score']:.4f}")

    # Model Selection: compare on validation ROC-AUC
    candidates = [
        ("Logistic Regression", lr_pipe, lr_cv_scores, lr_metrics, "logistic_regression"),
        ("Random Forest", rf_pipe, rf_cv_scores, rf_metrics, "random_forest")
    ]
    candidates.sort(key=lambda x: x[2].mean(), reverse=True)
    best_name, best_pipeline, best_cv, best_metrics, best_key = candidates[0]

    print(f"\nModel Selected: {best_name} (Highest CV ROC-AUC: {best_cv.mean():.4f})")

    top_features = get_feature_importances(best_pipeline, best_key)

    # Save artifact
    joblib.dump(best_pipeline, PIPELINE_PATH)
    print(f"Saved complete pipeline to: {PIPELINE_PATH}")

    metadata = {
        "model_name": f"ChurnIQ {best_name} v1",
        "algorithm": best_name,
        "version": "1.0.0",
        "trained_at": datetime.now(timezone.utc).isoformat(),
        "dataset": {
            "source": "IBM Telco Customer Churn (Demonstration Dataset)",
            "total_rows": int(len(df)),
            "train_rows": int(len(X_train)),
            "test_rows": int(len(X_test)),
            "historical_churn_rate": churn_rate,
        },
        "features": {
            "numeric": NUMERIC_FEATURES,
            "categorical": CATEGORICAL_FEATURES,
            "target": TARGET,
        },
        "candidates_comparison": {
            "Logistic Regression": {
                "cv_roc_auc_mean": round(float(lr_cv_scores.mean()), 4),
                "cv_roc_auc_std": round(float(lr_cv_scores.std()), 4),
                "test_metrics": lr_metrics,
            },
            "Random Forest": {
                "cv_roc_auc_mean": round(float(rf_cv_scores.mean()), 4),
                "cv_roc_auc_std": round(float(rf_cv_scores.std()), 4),
                "test_metrics": rf_metrics,
            }
        },
        "cv_results": {
            "strategy": "StratifiedKFold(n_splits=5)",
            "metric": "roc_auc",
            "mean": round(float(best_cv.mean()), 4),
            "std": round(float(best_cv.std()), 4),
            "scores": [round(float(s), 4) for s in best_cv],
        },
        "test_metrics": best_metrics,
        "top_features": top_features,
    }

    with open(METADATA_PATH, "w") as f:
        json.dump(metadata, f, indent=2)
    print(f"Saved metadata to: {METADATA_PATH}")


if __name__ == "__main__":
    main()
