"""Pydantic schemas for all Phase 4 endpoints."""

from __future__ import annotations

from enum import Enum
from typing import Any, Dict, List, Optional
from pydantic import BaseModel, Field, field_validator


class RiskLevel(str, Enum):
    high = "High"
    medium = "Medium"
    low = "Low"


# ── Prediction Input & Output ───────────────────────────────────────────────
class CustomerFeatures(BaseModel):
    """Input features for a single customer churn prediction."""
    customer_id: Optional[str] = Field(None, description="Optional customer reference ID")
    tenure: int = Field(..., ge=0, le=120, description="Months as customer")
    MonthlyCharges: float = Field(..., ge=0, le=250, description="Monthly charge in USD")
    TotalCharges: float = Field(..., ge=0, description="Total charges to date in USD")

    gender: str = Field(..., description="Male or Female")
    SeniorCitizen: str = Field(..., description="Yes or No")
    Partner: str = Field(..., description="Yes or No")
    Dependents: str = Field(..., description="Yes or No")
    PhoneService: str = Field(..., description="Yes or No")
    MultipleLines: str = Field(..., description="Yes / No / No phone service")
    InternetService: str = Field(..., description="DSL / Fiber optic / No")
    OnlineSecurity: str = Field(..., description="Yes / No / No internet service")
    OnlineBackup: str = Field(..., description="Yes / No / No internet service")
    DeviceProtection: str = Field(..., description="Yes / No / No internet service")
    TechSupport: str = Field(..., description="Yes / No / No internet service")
    StreamingTV: str = Field(..., description="Yes / No / No internet service")
    StreamingMovies: str = Field(..., description="Yes / No / No internet service")
    Contract: str = Field(..., description="Month-to-month / One year / Two year")
    PaperlessBilling: str = Field(..., description="Yes or No")
    PaymentMethod: str = Field(..., description="Payment method category")

    @field_validator("gender")
    @classmethod
    def validate_gender(cls, v: str) -> str:
        if v not in ("Male", "Female"):
            raise ValueError("gender must be 'Male' or 'Female'")
        return v

    @field_validator("SeniorCitizen", "Partner", "Dependents", "PhoneService", "PaperlessBilling")
    @classmethod
    def validate_yes_no(cls, v: str) -> str:
        if v not in ("Yes", "No"):
            raise ValueError("Value must be 'Yes' or 'No'")
        return v

    @field_validator("InternetService")
    @classmethod
    def validate_internet(cls, v: str) -> str:
        if v not in ("DSL", "Fiber optic", "No"):
            raise ValueError("InternetService must be 'DSL', 'Fiber optic', or 'No'")
        return v

    @field_validator("Contract")
    @classmethod
    def validate_contract(cls, v: str) -> str:
        if v not in ("Month-to-month", "One year", "Two year"):
            raise ValueError("Contract must be 'Month-to-month', 'One year', or 'Two year'")
        return v


class RiskFactor(BaseModel):
    factor: str
    impact: str
    description: str


class PredictionResult(BaseModel):
    churn_probability: float = Field(..., ge=0.0, le=1.0)
    churn_prediction: bool
    risk_level: RiskLevel
    risk_score: float = Field(..., ge=0.0, le=100.0)
    top_risk_factors: List[RiskFactor]
    retention_recommendations: List[str]
    model_version: str


class BulkPredictionRow(BaseModel):
    customerID: Optional[str] = None
    churn_probability: float
    churn_prediction: bool
    risk_level: RiskLevel
    risk_score: float
    tenure: Optional[int] = None
    MonthlyCharges: Optional[float] = None
    Contract: Optional[str] = None
    InternetService: Optional[str] = None


class BulkPredictionResponse(BaseModel):
    bulk_upload_id: Optional[str] = None
    file_name: Optional[str] = None
    total_records: int
    high_risk_count: int
    medium_risk_count: int
    low_risk_count: int
    average_churn_probability: float
    results: List[BulkPredictionRow]


# ── Customer & History Schemas ─────────────────────────────────────────────
class CustomerSummary(BaseModel):
    customerID: str
    gender: str
    SeniorCitizen: str
    tenure: int
    Contract: str
    MonthlyCharges: float
    TotalCharges: float
    InternetService: Optional[str] = None
    Churn: Optional[str] = None
    risk_level: Optional[RiskLevel] = None
    churn_probability: Optional[float] = None


class PaginatedCustomersResponse(BaseModel):
    total: int
    page: int
    page_size: int
    total_pages: int
    source: str = "empty"
    upload_id: Optional[str] = None
    items: List[CustomerSummary]


class CustomerDetailResponse(BaseModel):
    customerID: str
    profile: Dict[str, Any]
    services: Dict[str, Any]
    billing: Dict[str, Any]
    latest_prediction: Optional[PredictionResult] = None


# ── Analytics & Dashboard Schemas ──────────────────────────────────────────
class DashboardSummaryResponse(BaseModel):
    total_customers: int
    predicted_high_risk: int
    predicted_medium_risk: int
    predicted_low_risk: int
    historical_churn_rate: Optional[float] = None
    predicted_churn_rate: Optional[float] = None
    has_actual_labels: bool = False
    source: str = "empty"
    upload_id: Optional[str] = None
    sample_size: int = 0
    is_small_sample: bool = False
    total_batches: int = 0
    raw_total_count: int = 0
    total_predictions_performed: int
    monthly_charges_comparison: List[Dict[str, Any]] = Field(default_factory=list)
    contract_analysis: List[Dict[str, Any]] = Field(default_factory=list)
    tenure_analysis: List[Dict[str, Any]] = Field(default_factory=list)
    payment_method_analysis: List[Dict[str, Any]] = Field(default_factory=list)


class DistributionItem(BaseModel):
    name: str
    value: int
    percentage: float
    color: Optional[str] = None


class AnalyticsDistributionResponse(BaseModel):
    title: str
    source: str = "empty"
    has_actual_labels: bool = False
    data: List[DistributionItem]


# ── Model Insight Schemas ──────────────────────────────────────────────────
class ModelInfoResponse(BaseModel):
    status: str
    model_name: Optional[str] = None
    version: Optional[str] = None
    algorithm: Optional[str] = None
    trained_at: Optional[str] = None
    dataset: Optional[Dict[str, Any]] = None
    hyperparameters: Optional[Dict[str, Any]] = None
    training_dataset: Optional[str] = None
    training_records: Optional[int] = None
    num_features: Optional[int] = None
    threshold: Optional[float] = None


class ModelMetricsResponse(BaseModel):
    accuracy: float
    precision: float
    recall: float
    f1_score: float
    roc_auc: float
    confusion_matrix: Dict[str, int]
    classification_report: Dict[str, Any]
    test_set_size: int
    churn_rate_test: float
    model_name: Optional[str] = None
    model_comparison: List[Dict[str, Any]] = Field(default_factory=list)


class FeatureImportanceItem(BaseModel):
    feature: str
    importance: float
