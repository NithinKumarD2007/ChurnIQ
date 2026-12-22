# ChurnIQ — Project Status

**Current Phase:** Phase 8 — Production Auth Investigation & Fix Verified (Ready for Redeploy)
**Latest Git Commit:** `8d31330` — Phase 4 Backend API (Phases 5–8 + Auth Fix ready to commit)
**Last Updated:** 2026-12-05 22:25 IST

---

## ✅ Completed — Phase 1 (Foundation)
- [x] Git repository initialized on `main` branch
- [x] Basic layout, Vite + React scaffolding, design tokens, and base styles
- [x] FastAPI base setup with health check and pytest verification

---

## ✅ Completed — Phase 2 (Frontend Development)
- [x] All 8 core pages and 3 auth pages built with actual page components (no placeholders)
- [x] Full React Router tree wired in `App.jsx` across 11 routes (`/login`, `/register`, `/forgot-password`, `/dashboard`, `/customers`, `/customers/:customerId`, `/predict`, `/bulk-analysis`, `/analytics`, `/model-insights`, `/history`, `/settings`)
- [x] `AuthProvider` integrated in `main.jsx` wrapping `<App />`
- [x] `ProtectedRoute` guarding application routes (with pre-Supabase UI inspection support)
- [x] FormField, DataTable, StatCard, Recharts wrappers, Pagination, and Error/Empty states
- [x] Modular service layers (`api.js`, `authService.js`, `customerService.js`, `dashboardService.js`, `predictionService.js`, `analyticsService.js`, `modelService.js`)
- [x] Production build clean: `npm run build` (✓ 2,277 modules transformed, exit 0)
- [x] Committed to git (`b24a9cb`)

---

## ✅ Completed — Phase 3 (Machine Learning Pipeline)
- [x] IBM Telco Customer Churn dataset cleaned and processed (`backend/artifacts/telco_churn_processed.csv`)
- [x] Evaluated Logistic Regression vs Random Forest on 5-fold Stratified CV & held-out test split
- [x] Model Selection: Random Forest selected (Validation CV ROC-AUC: 0.8472 vs. 0.8460)
- [x] Complete serialized pipeline saved: `backend/artifacts/churn_pipeline_v1.joblib`
- [x] Comprehensive metrics, feature importance, and comparison metadata saved: `backend/artifacts/churn_metadata_v1.json`
- [x] Singleton predictor `backend/app/ml/predictor.py` verified with actual customer data
- [x] `MODEL_CARD.md` generated with genuine test metrics (ROC-AUC 0.8426, Churn Recall 79.41%)
- [x] Committed to git (`c454a42`)

---

## ✅ Completed — Phase 4 (FastAPI Backend Development)
- [x] Individual prediction endpoint `POST /api/predict` with feature validation and risk factor attribution
- [x] Bulk prediction endpoint `POST /api/predict/bulk` with size validation and batch aggregation
- [x] Customer directory endpoints (`GET /api/customers`, `GET /api/customers/{id}`) with pagination and search
- [x] Dashboard & Analytics endpoints (`GET /api/dashboard/summary`, `GET /api/dashboard/churn-distribution`, `GET /api/dashboard/risk-distribution`, `GET /api/analytics/churn`, `GET /api/analytics/segments`)
- [x] Model insights endpoints (`GET /api/model/info`, `GET /api/model/metrics`, `GET /api/model/features`)
- [x] In-memory demonstration repository (`CustomerRepository`) keeping DB functionality separated prior to Phase 5 Supabase integration
- [x] Centralized error handler and structured logging (`churniq.api`)
- [x] 10/10 pytest suite passing in `backend/tests/`
- [x] OpenAPI/Swagger documentation verified across 15 API routes

---

## ✅ Completed — Phase 5 (Supabase Database & Auth Integration)
- [x] Supabase SQL migrations created (`supabase/migrations/001_initial_schema.sql` for `profiles`, `model_versions`, `customers`, `bulk_uploads`, `predictions`)
- [x] Row-Level Security (RLS) policies and auto-profile trigger implemented (`supabase/migrations/002_rls_policies.sql`)
- [x] Pure-Python HMAC-SHA256 JWT verification & FastAPI auth dependencies (`backend/app/core/auth.py`, `GET /api/auth/me`)
- [x] User-isolated prediction & bulk upload persistence with optional Supabase PostgREST sync (`backend/app/services/customer_repo.py`)
- [x] Frontend Supabase GoTrue REST client, `authService.js`, `AuthContext.jsx`, and Axios Bearer token forwarding
- [x] 17/17 pytest tests passing (`tests/test_api.py`, `tests/test_auth.py`, `tests/test_health.py`) & `npm run build` clean (2,278 modules)
- Note: Live Supabase project credentials are not yet provisioned; `.env.example` files document required variables.

---

## ✅ Completed — Phase 6 (Full-Stack Integration)
- [x] Computed real dataset-driven dashboard charts (`monthly_charges_comparison`, `contract_analysis`, `tenure_analysis`, `payment_method_analysis`) and churn analytics (`churn_by_contract`, `churn_by_tenure_group`, `churn_by_payment_method`, `churn_by_internet_service`, `churn_by_charge_range`, `groups`) in `CustomerRepository`
- [x] Aligned `Dashboard.jsx`, `Customers.jsx`, `CustomerDetails.jsx`, `Prediction.jsx`, `BulkAnalysis.jsx`, `ModelInsights.jsx`, `PredictionHistory.jsx`, and `Settings.jsx` with FastAPI & Supabase contracts
- [x] Added customer sorting (`sort_by`, `sort_order`), `GET /api/customers/{id}/predictions`, and `GET /api/predictions/{id}` with user isolation
- [x] Exposed model comparison & training metadata in `ChurnPredictor.get_info()` / `get_metrics()`
- [x] Verified `18/18` backend pytest tests passing (`tests/test_api.py`, `tests/test_auth.py`, `tests/test_health.py`) and `npm run build` clean (2,278 modules)

---

## ✅ Completed — Phase 7 (Verification & Testing)
- [x] **Backend Pytest Suite**: `19/19` tests passing (`tests/test_api.py`, `tests/test_auth.py`, `tests/test_health.py`)
- [x] **Live FastAPI + Swagger Verification**: `18/18` live HTTP checks passing against `uvicorn app.main:app` (`/health`, `/docs`, `/openapi.json`, `/api/model/*`, `/api/dashboard/*`, `/api/analytics/*`, `/api/customers/*`, `/api/predict`, `/api/predict/bulk`, `/api/auth/me`)
- [x] **CSV Edge-Case Fixes**: Added missing-column `400` validation and `SeniorCitizen` (`0`/`1` → `No`/`Yes`) normalization in `backend/app/api/routes/predict.py`
- [x] **Security & Responsive Audit**: Verified zero service-role/secret leaks in `frontend/src/`, `401` enforcement on missing/invalid JWTs, RLS user-isolation policies, and mobile/tablet CSS breakpoints in `frontend/src/styles/global.css`
- [x] **Frontend Production Build**: `npm run build` clean (`2278` modules transformed, exit `0`)

---

## ✅ Completed — Phase 8 (Production Preparation & Documentation)
- [x] **ML Artifact Tracking**: Inspected sizes (`churn_pipeline_v1.joblib` 2.30 MB, `telco_churn_processed.csv` 879.6 KB, `churn_metadata_v1.json` 6.64 KB — all safe for Git) and updated `.gitignore` to track only those 3 artifacts
- [x] **Deployment Configs**: Added root `render.yaml` (`uvicorn app.main:app --host 0.0.0.0 --port $PORT`, `/health` check), `frontend/vercel.json` (SPA rewrite), and restored `frontend/.env.example`
- [x] **Auth Security Hardening**: Updated `backend/app/core/auth.py` to support Supabase `ES256` JWKS verification (matching live project's `ES256` EC key) + `HS256` and fail closed in `APP_ENV=production` when keys are missing; added `cryptography>=43.0.0` to `backend/requirements.txt`
- [x] **Documentation**: Completed `README.md` with Mermaid architecture diagram, local setup, ML metrics, API table, database schema, env config, and Render/Vercel/Supabase deployment guides
- [x] **Verification**: `21/21` backend pytest tests passing, `npm run build` clean (`2278` modules), `.env` files confirmed ignored by Git

---

## ⏳ Remaining — Live Cloud Deployment & Config Updates
- Update Render `CORS_ORIGINS` to include `https://churn-iq-two.vercel.app` (currently returning `Access-Control-Allow-Origin: None` for Vercel origin)
- Confirm existing unconfirmed Supabase test user(s) in Supabase Dashboard (or configure custom SMTP to lift Supabase's built-in ~2–4 emails/hr rate limit)
- Commit, push, and redeploy Vercel (`https://churn-iq-two.vercel.app`) & Render (`https://churniq-api-17r5.onrender.com`)
- Verify live login, dashboard, single/bulk prediction, history, and logout flows with a confirmed account
