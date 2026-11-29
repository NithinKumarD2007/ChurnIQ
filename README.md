# ChurnIQ — Telecom Customer Churn Intelligence

A production-oriented machine learning web application for telecommunications customer churn analytics, individual & bulk risk prediction, feature attribution, and retention prioritization.

> **Data Notice:** Initial model development and demonstration use the publicly available historical IBM Telco Customer Churn dataset. This application does not connect to live telecom carrier systems.

## Current Status

Currently in **Phase 1 — Project Initialization** (repository setup, Modern Minimal SaaS Analytics design system, React + Vite shell, FastAPI skeleton with `/health` endpoint). See [PROJECT_STATUS.md](./PROJECT_STATUS.md) for detailed progress.

## Planned Architecture

- **Frontend:** React (ES6+ JavaScript, no TypeScript), Vite, React Router DOM, Recharts, Axios, Lucide React
- **Backend:** Python 3.11+, FastAPI, Uvicorn, Pydantic, Pandas, NumPy, Scikit-learn, Joblib
- **Database & Auth:** Supabase PostgreSQL (with Row Level Security) & Supabase Auth
- **Deployment:** Vercel (frontend), Render (backend), Supabase (database/auth)

## Local Development (Phase 1)

### Backend
```bash
cd backend
python -m venv .venv
# Windows: .venv\Scripts\activate
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

### Frontend
```bash
cd frontend
npm install
npm run dev
```
