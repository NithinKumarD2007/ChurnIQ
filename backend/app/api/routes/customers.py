"""FastAPI routes for customer directory, profiles, and prediction history with Auth."""

from __future__ import annotations

from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query, status

from app.core.auth import AuthUser, get_current_user_optional, get_current_user_required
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
    summary="List paginated customers for active workspace source",
)
async def list_customers(
    page: int = Query(1, ge=1, description="Page number"),
    page_size: int = Query(10, ge=1, le=100, description="Items per page"),
    search: Optional[str] = Query(None, description="Search by Customer ID"),
    churn: Optional[str] = Query(None, description="Filter by churn status (Yes/No)"),
    churn_status: Optional[str] = Query(None, description="Alias for churn status filter"),
    contract: Optional[str] = Query(None, description="Filter by Contract type"),
    sort_by: Optional[str] = Query(None, description="Sort column (tenure, monthly_charges, total_charges, churn_probability)"),
    sort_order: str = Query("desc", description="Sort order (asc/desc)"),
    source: str = Query("latest", description="Workspace source: latest, batch, all, or demo"),
    upload_id: Optional[str] = Query(None, description="Specific bulk upload ID when source=batch"),
    current_user: Optional[AuthUser] = Depends(get_current_user_optional),
):
    search_val = search if isinstance(search, str) else None
    churn_val = churn if isinstance(churn, str) else (churn_status if isinstance(churn_status, str) else None)
    contract_val = contract if isinstance(contract, str) else None
    sort_by_val = sort_by if isinstance(sort_by, str) else None
    sort_order_val = sort_order if isinstance(sort_order, str) else "desc"
    source_val = source if isinstance(source, str) else "latest"
    upload_id_val = upload_id if isinstance(upload_id, str) else None
    user_id = current_user.id if isinstance(current_user, AuthUser) else None

    repo = CustomerRepository.get()
    result = repo.list_customers(
        page=page if isinstance(page, int) else 1,
        page_size=page_size if isinstance(page_size, int) else 10,
        search=search_val,
        churn_filter=churn_val,
        contract_filter=contract_val,
        sort_by=sort_by_val,
        sort_order=sort_order_val,
        source=source_val,
        upload_id=upload_id_val,
        user_id=user_id,
    )
    return PaginatedCustomersResponse(
        total=result["total"],
        page=result["page"],
        page_size=result["page_size"],
        total_pages=result["total_pages"],
        source=result.get("source", "empty"),
        upload_id=result.get("upload_id"),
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
async def get_customer_predictions(
    customer_id: str,
    current_user: Optional[AuthUser] = Depends(get_current_user_optional),
):
    repo = CustomerRepository.get()
    record = repo.get_customer(customer_id)
    if not record:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Customer '{customer_id}' not found.",
        )
    user_id = current_user.id if isinstance(current_user, AuthUser) else None
    return repo.get_customer_predictions(customer_id, user_id=user_id)


@router.get(
    "/predictions",
    summary="List past prediction audit logs (no 50-record cap; isolated by user when authenticated)",
)
async def list_predictions(
    limit: Optional[int] = Query(None, ge=1, description="Optional max records (omit for all)"),
    current_user: Optional[AuthUser] = Depends(get_current_user_optional),
):
    repo = CustomerRepository.get()
    user_id = current_user.id if isinstance(current_user, AuthUser) else None
    limit_val = limit if isinstance(limit, int) else None
    return repo.get_prediction_history(user_id=user_id, limit=limit_val)


@router.get(
    "/predictions/{prediction_id}",
    summary="Get a single prediction audit record",
)
async def get_prediction_detail(
    prediction_id: str,
    current_user: Optional[AuthUser] = Depends(get_current_user_optional),
):
    repo = CustomerRepository.get()
    user_id = current_user.id if isinstance(current_user, AuthUser) else None
    record = repo.get_prediction_by_id(prediction_id, user_id=user_id)
    if not record:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Prediction '{prediction_id}' not found.",
        )
    return record


@router.get(
    "/auth/me",
    summary="Get currently authenticated Supabase profile",
)
async def get_my_profile(current_user: AuthUser = Depends(get_current_user_required)):
    return {
        "id": current_user.id,
        "email": current_user.email,
        "role": current_user.role,
        "user_metadata": current_user.user_metadata,
    }
