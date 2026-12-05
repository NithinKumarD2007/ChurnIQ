# ChurnIQ — Telecom Customer Churn Intelligence

ChurnIQ is a full-stack machine learning SaaS application for telecommunications customer churn analytics, individual and batch risk prediction, feature attribution, and retention prioritization.

> **Data Notice:** Model training and customer directory demonstrations use the publicly available IBM Telco Customer Churn dataset (`7,043` records). This application does not connect to live telecom carrier billing systems.

---

## System Architecture

```mermaid
flowchart LR
    U["User Browser"] -->|HTTPS| V["React + Vite Frontend (Vercel)"]
    V -->|GoTrue REST Auth| SA["Supabase Auth (ES256 / HS256 JWT)"]
    V -->|Axios + Bearer JWT| API["FastAPI Backend (Render)"]
    API -->|JWKS / HMAC Verify| SA
    API -->|Inference| ML["Scikit-learn Pipeline (Random Forest v1)"]
    API -->|PostgREST + RLS| DB["Supabase PostgreSQL"]
```

---

## Technology Stack

- **Frontend:** React 18 (ES6+ JavaScript), Vite 5, React Router DOM 6, Recharts, Axios, Lucide React
- **Backend:** Python 3.11, FastAPI, Uvicorn, Pydantic v2, Pandas, NumPy, Scikit-learn, Joblib, Cryptography
- **Database & Auth:** Supabase PostgreSQL (Row-Level Security) + Supabase Auth (`ES256` JWKS & `HS256`)
- **Deployment:** Render (FastAPI API), Vercel (React SPA), Supabase (Auth + PostgreSQL)

---

## Project Structure

```text
churniq/
├── backend/
│   ├── app/
│   │   ├── api/routes/         # health, predict, customers, analytics, model
│   │   ├── core/               # config, logging, JWT auth (ES256 JWKS + HS256)
│   │   ├── ml/                 # singleton ChurnPredictor loader
│   │   ├── schemas/            # Pydantic v2 request/response models
│   │   └── services/           # CustomerRepository (CSV + Supabase PostgREST)
│   ├── artifacts/              # churn_pipeline_v1.joblib, churn_metadata_v1.json, telco_churn_processed.csv
│   ├── tests/                  # pytest suite (test_api.py, test_auth.py, test_health.py)
│   ├── training/               # ML training pipeline
│   ├── .env.example
│   └── requirements.txt
├── frontend/
│   ├── src/
│   │   ├── components/         # layout, common, charts, forms, tables
│   │   ├── context/            # AuthContext (Supabase session state)
│   │   ├── pages/              # Dashboard, Customers, Prediction, BulkAnalysis, Analytics, ModelInsights, History, Settings
│   │   ├── services/           # api.js, supabaseClient.js, authService, customerService, predictionService, analyticsService, modelService
│   │   ├── styles/             # tokens.css, global.css (responsive breakpoints)
│   │   └── utils/              # csvUtils, formatters, validators, constants
│   ├── .env.example
│   ├── vercel.json             # SPA rewrite rule for React Router
│   └── package.json
├── supabase/migrations/        # 001_initial_schema.sql, 002_rls_policies.sql
├── render.yaml                 # Render web service configuration
├── MODEL_CARD.md               # Model evaluation and limitations
└── PROJECT_STATUS.md
```

---

## Installation & Local Development

### Prerequisites
- Python `3.11+`
- Node.js `18+` and `npm`
- A Supabase project (optional for offline ML/API testing, required for live auth & persistence)

### 1. Backend Setup
```bash
cd backend
python -m venv .venv
# Windows PowerShell: .venv\Scripts\Activate.ps1
# macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
uvicorn app.main:app --reload --port 8000
```
Swagger UI is available at `http://localhost:8000/docs`.

### 2. Frontend Setup
```bash
cd frontend
npm install
cp .env.example .env
npm run dev
```
Open `http://localhost:5173`.

### 3. Running Tests & Builds
```bash
# Backend tests
cd backend
python -m pytest tests/ -v -p no:asyncio

# Frontend production build
cd frontend
npm run build
```

---

## Machine Learning Pipeline & Evaluation

Training (`backend/training/train.py`) evaluates **Logistic Regression** and **Random Forest** on a stratified 80/20 split (`5,634` train / `1,409` test) with 5-fold cross-validation and saves the complete preprocessing + classifier pipeline to `backend/artifacts/churn_pipeline_v1.joblib`.

| Model | 5-Fold CV ROC-AUC | Test ROC-AUC | Test Accuracy | Test Precision | Test Recall | Test F1 |
| --- | --- | --- | --- | --- | --- | --- |
| **Random Forest (Selected)** | **0.8472** | **0.8426** | **75.44%** | **52.47%** | **79.41%** | **63.19%** |
| Logistic Regression | 0.8460 | 0.8415 | 73.81% | 50.43% | 78.34% | 61.36% |

See [MODEL_CARD.md](./MODEL_CARD.md) for full details and confusion matrix breakdown.

---

## API Documentation

| Method | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/health` | Public | Service health and readiness status |
| `GET` | `/docs` | Public | Interactive Swagger / OpenAPI documentation |
| `POST` | `/api/predict` | Optional JWT | Score a single customer and persist prediction |
| `POST` | `/api/predict/bulk` | Optional JWT | Batch score a CSV file (max 10 MB / 5,000 rows) |
| `GET` | `/api/customers` | Public | Paginated, searchable, sortable customer directory |
| `GET` | `/api/customers/{id}` | Public | Full customer profile, services, and billing |
| `GET` | `/api/customers/{id}/predictions` | Optional JWT | Prediction audit records for a customer |
| `GET` | `/api/predictions` | Optional JWT | User-isolated prediction history |
| `GET` | `/api/predictions/{id}` | Optional JWT | Single prediction audit record |
| `GET` | `/api/dashboard/summary` | Public | Top KPI metrics and chart aggregations |
| `GET` | `/api/dashboard/churn-distribution` | Public | Historical retained vs churned distribution |
| `GET` | `/api/dashboard/risk-distribution` | Public | Predicted High / Medium / Low risk tiers |
| `GET` | `/api/analytics/churn` | Public | Churn rates by contract, tenure, payment, internet, charges |
| `GET` | `/api/analytics/segments` | Public | High-risk / safe segments and dynamic `group_by` counts |
| `GET` | `/api/model/info` | Public | Model version, algorithm, and dataset metadata |
| `GET` | `/api/model/metrics` | Public | Held-out test metrics and model comparison |
| `GET` | `/api/model/features` | Public | Top feature importances from the fitted Random Forest |
| `GET` | `/api/auth/me` | Required JWT | Authenticated Supabase user profile (`401` if unauthenticated) |

---

## Database Schema & Supabase Configuration

SQL migrations live in `supabase/migrations/`:
1. `001_initial_schema.sql`: Creates `profiles`, `model_versions`, `customers`, `bulk_uploads`, and `predictions` with foreign keys, constraints, and analytics indexes.
2. `002_rls_policies.sql`: Enables Row-Level Security (RLS) on all tables, adds `handle_new_user()` signup trigger, and enforces `auth.uid() = user_id` user isolation on `bulk_uploads` and `predictions`.

### Applying Migrations
Run both SQL files in order inside the **Supabase Dashboard → SQL Editor** (or via `supabase db push`).

### JWT Verification
The backend verifies incoming Supabase Bearer tokens using:
- **ES256 (default in modern Supabase projects):** Fetches public ECDSA P-256 keys from `<SUPABASE_URL>/auth/v1/.well-known/jwks.json`.
- **HS256:** Verifies HMAC-SHA256 signatures using `SUPABASE_JWT_SECRET`.
- In `APP_ENV=production`, missing verification keys fail closed with `HTTP 401`.

---

## Environment Configuration

Never commit `.env` files or real credentials.

### Backend (`backend/.env`)
```env
APP_NAME=ChurnIQ API
APP_ENV=production
LOG_LEVEL=INFO
CORS_ORIGINS=https://your-vercel-app.vercel.app
MODEL_ARTIFACT_PATH=artifacts/churn_pipeline_v1.joblib
MAX_CSV_UPLOAD_MB=10
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_ANON_KEY=your-supabase-anon-key
SUPABASE_SERVICE_ROLE_KEY=your-supabase-service-role-key
SUPABASE_JWT_SECRET=your-supabase-jwt-secret
DATABASE_URL=postgresql://postgres:password@db.your-project.supabase.co:5432/postgres
```

### Frontend (`frontend/.env`)
```env
VITE_API_BASE_URL=https://your-render-backend.onrender.com
VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_ANON_KEY=your-supabase-anon-key
```

---

## Deployment

### Backend on Render (`render.yaml`)
1. Push this repository to GitHub.
2. In **Render → New → Blueprint** (or Web Service), select the repository.
3. `render.yaml` configures:
   - **Root Directory:** `backend`
   - **Build Command:** `pip install -r requirements.txt`
   - **Start Command:** `uvicorn app.main:app --host 0.0.0.0 --port $PORT`
   - **Health Check:** `/health`
4. Set the secret environment variables in the Render dashboard (`CORS_ORIGINS`, `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_JWT_SECRET`, `DATABASE_URL`).

### Frontend on Vercel (`frontend/vercel.json`)
1. In **Vercel → Add New Project**, import the repository and set **Root Directory** to `frontend`.
2. Framework preset: **Vite** (`npm run build`, output directory `dist`).
3. `frontend/vercel.json` rewrites all routes to `/index.html` for React Router.
4. Set `VITE_API_BASE_URL`, `VITE_SUPABASE_URL`, and `VITE_SUPABASE_ANON_KEY` in Vercel Environment Variables and deploy.
5. Update `CORS_ORIGINS` on Render to your live Vercel URL and add the Vercel URL to **Supabase → Authentication → URL Configuration**.
