"""FastAPI routes for customer directory, profiles, and prediction history."""

from __future__ import annotations

from typing import List, Optional
from fastapi import APIRouter, HTTPException, Query, status

from app.schemas.prediction import (
    CustomerDetailResponse,
    CustomerSummary,
    PaginatedCustomersResponse,
)
from app.services.customer_repo import CustomerRepository

router = APIRouter(prefix="/api", tags=["Customers"])


@router.get(
    "/customers",
    response_model=PaginatedCustomersResponse,
    summary="List paginated customers with optional filtering",
)
async def list_customers(
    page: int = Query(1, ge=1, description="Page number"),
    page_size: int = Query(10, ge=1, le=100, description="Items per page"),
    search: Optional[str] = Query(None, description="Search by Customer ID"),
    churn: Optional[str] = Query(None, description="Filter by churn status (Yes/No)"),
    contract: Optional[str] = Query(None, description="Filter by Contract type"),
):
    # Normalize potential FastAPI Query default objects when called directly
    search_val = search if isinstance(search, str) else None
    churn_val = churn if isinstance(churn, str) else None
    contract_val = contract if isinstance(contract, str) else None

    repo = CustomerRepository.get()
    result = repo.list_customers(
        page=page if isinstance(page, int) else 1,
        page_size=page_size if isinstance(page_size, int) else 10,
        search=search_val,
        churn_filter=churn_val,
        contract_filter=contract_val,
    )
    return PaginatedCustomersResponse(
        total=result["total"],
        page=result["page"],
        page_size=result["page_size"],
        total_pages=result["total_pages"],
        items=[CustomerSummary(**item) for item in result["items"]],
    )


@router.get(
    "/customers/{customer_id}",
    response_model=CustomerDetailResponse,
    summary="Get customer detail profile and billing info",
)
async def get_customer(customer_id: str):
    repo = CustomerRepository.get()
    record = repo.get_customer(customer_id)
    if not record:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Customer '{customer_id}' was not found in directory.",
        )

    profile = {
        "customerID": record.get("customerID"),
        "gender": record.get("gender"),
        "SeniorCitizen": record.get("SeniorCitizen"),
        "Partner": record.get("Partner"),
        "Dependents": record.get("Dependents"),
        "tenure": record.get("tenure"),
        "Churn": record.get("Churn"),
    }
    services = {
        "PhoneService": record.get("PhoneService"),
        "MultipleLines": record.get("MultipleLines"),
        "InternetService": record.get("InternetService"),
        "OnlineSecurity": record.get("OnlineSecurity"),
        "OnlineBackup": record.get("OnlineBackup"),
        "DeviceProtection": record.get("DeviceProtection"),
        "TechSupport": record.get("TechSupport"),
        "StreamingTV": record.get("StreamingTV"),
        "StreamingMovies": record.get("StreamingMovies"),
    }
    billing = {
        "Contract": record.get("Contract"),
        "PaperlessBilling": record.get("PaperlessBilling"),
        "PaymentMethod": record.get("PaymentMethod"),
        "MonthlyCharges": record.get("MonthlyCharges"),
        "TotalCharges": record.get("TotalCharges"),
    }

    return CustomerDetailResponse(
        customerID=customer_id,
        profile=profile,
        services=services,
        billing=billing,
    )


@router.get(
    "/customers/{customer_id}/predictions",
    summary="Get prediction records for a specific customer",
)
async def get_customer_predictions(customer_id: str):
    repo = CustomerRepository.get()
    record = repo.get_customer(customer_id)
    if not record:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Customer '{customer_id}' not found.",
        )
    return []


@router.get(
    "/predictions",
    summary="List past prediction audit logs",
)
async def list_predictions(limit: int = Query(50, ge=1, le=500)):
    repo = CustomerRepository.get()
    return repo.get_prediction_history(limit=limit)
