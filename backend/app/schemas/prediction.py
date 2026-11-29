"""Pydantic schemas for prediction endpoints."""

from __future__ import annotations

from enum import Enum
from typing import Optional

from pydantic import BaseModel, Field, field_validator


class RiskLevel(str, Enum):
    high = "High"
    medium = "Medium"
    low = "Low"


class CustomerFeatures(BaseModel):
    """Input features for a single customer churn prediction."""

    # --- Numeric ---
    tenure: int = Field(..., ge=0, le=120, description="Months as customer")
    MonthlyCharges: float = Field(..., ge=0, le=200, description="Monthly charge in USD")
    TotalCharges: float = Field(..., ge=0, description="Total charges to date in USD")

    # --- Categorical (match IBM Telco column names exactly) ---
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
    PaymentMethod: str = Field(
        ...,
        description="Electronic check / Mailed check / Bank transfer (automatic) / Credit card (automatic)",
    )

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


class PredictionResult(BaseModel):
    """Single-customer prediction output."""

    churn_probability: float = Field(..., ge=0.0, le=1.0)
    churn_prediction: bool
    risk_level: RiskLevel
    risk_score: float = Field(..., ge=0.0, le=100.0)
    top_risk_factors: list[dict]
    retention_recommendations: list[str]
    model_version: str


class BulkPredictionRow(BaseModel):
    """One row of a bulk prediction result (may include customerID)."""

    customerID: Optional[str] = None
    churn_probability: float
    churn_prediction: bool
    risk_level: RiskLevel
    risk_score: float
    # Echo back a subset of features for display
    tenure: Optional[int] = None
    MonthlyCharges: Optional[float] = None
    Contract: Optional[str] = None
    InternetService: Optional[str] = None


class BulkPredictionResponse(BaseModel):
    total_records: int
    high_risk_count: int
    medium_risk_count: int
    low_risk_count: int
    average_churn_probability: float
    results: list[BulkPredictionRow]
