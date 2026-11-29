# NEXT_TASK: Phase 4 — Backend API Development

## Current Task
Implement the core FastAPI endpoints connecting the frontend service interfaces to the ML predictor and demonstration database.

## Acceptance Criteria
1. Prediction Endpoints:
   - `POST /api/predict`: Single-customer inference returning probability, risk category, key factors, and retention advice.
   - `POST /api/predict/bulk`: Multipart CSV upload & JSON batch scoring with summary statistics.
2. Model Insight Endpoints:
   - `GET /api/model/info`: Return model metadata, version, algorithm details.
   - `GET /api/model/metrics`: Return test metrics, confusion matrix, ROC-AUC.
   - `GET /api/model/features`: Return top ranked feature importances.
3. Customer & Analytics Endpoints:
   - `GET /api/customers`: Paginated customer list with search & filter support.
   - `GET /api/customers/{id}`: Customer detail record and feature payload.
   - `GET /api/analytics/churn`: Aggregated historical churn distributions.
4. Testing & Verification:
   - Expand `tests/test_predict.py` and `tests/test_model.py`.
   - Verify all endpoints respond with HTTP 200 using valid payloads.
