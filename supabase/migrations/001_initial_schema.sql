-- ==============================================================================
-- ChurnIQ — Phase 5: Supabase PostgreSQL Initial Schema
-- Migration: 001_initial_schema.sql
-- ==============================================================================

-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- 1. PROFILES (extends Supabase auth.users)
CREATE TABLE IF NOT EXISTS public.profiles (
    id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    full_name TEXT,
    email TEXT UNIQUE NOT NULL,
    role TEXT DEFAULT 'analyst' CHECK (role IN ('admin', 'analyst', 'manager')),
    created_at TIMESTAMPTZ DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL
);

-- 2. MODEL_VERSIONS (Tracks ML model releases and evaluation metrics)
CREATE TABLE IF NOT EXISTS public.model_versions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    model_name TEXT NOT NULL,
    version TEXT UNIQUE NOT NULL,
    algorithm TEXT NOT NULL,
    accuracy NUMERIC(5, 4),
    precision NUMERIC(5, 4),
    recall NUMERIC(5, 4),
    f1_score NUMERIC(5, 4),
    roc_auc NUMERIC(5, 4),
    confusion_matrix JSONB,
    hyperparameters JSONB,
    is_active BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMPTZ DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL
);

-- 3. CUSTOMERS (Telecom customer master directory)
CREATE TABLE IF NOT EXISTS public.customers (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    customer_id TEXT UNIQUE NOT NULL,
    gender TEXT CHECK (gender IN ('Male', 'Female')),
    senior_citizen TEXT CHECK (senior_citizen IN ('Yes', 'No')),
    partner TEXT CHECK (partner IN ('Yes', 'No')),
    dependents TEXT CHECK (dependents IN ('Yes', 'No')),
    tenure INTEGER NOT NULL CHECK (tenure >= 0),
    phone_service TEXT CHECK (phone_service IN ('Yes', 'No')),
    multiple_lines TEXT CHECK (multiple_lines IN ('Yes', 'No', 'No phone service')),
    internet_service TEXT CHECK (internet_service IN ('DSL', 'Fiber optic', 'No')),
    online_security TEXT CHECK (online_security IN ('Yes', 'No', 'No internet service')),
    online_backup TEXT CHECK (online_backup IN ('Yes', 'No', 'No internet service')),
    device_protection TEXT CHECK (device_protection IN ('Yes', 'No', 'No internet service')),
    tech_support TEXT CHECK (tech_support IN ('Yes', 'No', 'No internet service')),
    streaming_tv TEXT CHECK (streaming_tv IN ('Yes', 'No', 'No internet service')),
    streaming_movies TEXT CHECK (streaming_movies IN ('Yes', 'No', 'No internet service')),
    contract TEXT NOT NULL CHECK (contract IN ('Month-to-month', 'One year', 'Two year')),
    paperless_billing TEXT CHECK (paperless_billing IN ('Yes', 'No')),
    payment_method TEXT NOT NULL,
    monthly_charges NUMERIC(10, 2) NOT NULL CHECK (monthly_charges >= 0),
    total_charges NUMERIC(12, 2) NOT NULL CHECK (total_charges >= 0),
    churn TEXT CHECK (churn IN ('Yes', 'No')),
    created_at TIMESTAMPTZ DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL
);

-- 4. BULK_UPLOADS (Tracks batch CSV prediction jobs uploaded by users)
CREATE TABLE IF NOT EXISTS public.bulk_uploads (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    file_name TEXT NOT NULL,
    total_records INTEGER NOT NULL DEFAULT 0,
    high_risk_count INTEGER NOT NULL DEFAULT 0,
    medium_risk_count INTEGER NOT NULL DEFAULT 0,
    low_risk_count INTEGER NOT NULL DEFAULT 0,
    average_churn_probability NUMERIC(5, 4) NOT NULL DEFAULT 0.0,
    model_version TEXT REFERENCES public.model_versions(version) ON UPDATE CASCADE ON DELETE SET NULL,
    created_at TIMESTAMPTZ DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL
);

-- 5. PREDICTIONS (Audit log of individual and bulk customer prediction outcomes)
CREATE TABLE IF NOT EXISTS public.predictions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    customer_id TEXT REFERENCES public.customers(customer_id) ON UPDATE CASCADE ON DELETE SET NULL,
    bulk_upload_id UUID REFERENCES public.bulk_uploads(id) ON DELETE CASCADE,
    prediction_type TEXT NOT NULL CHECK (prediction_type IN ('single', 'bulk')),
    churn_probability NUMERIC(5, 4) NOT NULL CHECK (churn_probability >= 0.0 AND churn_probability <= 1.0),
    churn_prediction BOOLEAN NOT NULL,
    risk_level TEXT NOT NULL CHECK (risk_level IN ('High', 'Medium', 'Low')),
    risk_score NUMERIC(5, 2) NOT NULL,
    top_risk_factors JSONB,
    retention_recommendations JSONB,
    model_version TEXT NOT NULL,
    created_at TIMESTAMPTZ DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL
);

-- ── INDEXES FOR HIGH-THROUGHPUT ANALYTICS & FILTERING ──────────────────────
CREATE INDEX IF NOT EXISTS idx_customers_customer_id ON public.customers(customer_id);
CREATE INDEX IF NOT EXISTS idx_customers_contract ON public.customers(contract);
CREATE INDEX IF NOT EXISTS idx_customers_churn ON public.customers(churn);
CREATE INDEX IF NOT EXISTS idx_customers_tenure ON public.customers(tenure);

CREATE INDEX IF NOT EXISTS idx_predictions_user_id ON public.predictions(user_id);
CREATE INDEX IF NOT EXISTS idx_predictions_customer_id ON public.predictions(customer_id);
CREATE INDEX IF NOT EXISTS idx_predictions_bulk_id ON public.predictions(bulk_upload_id);
CREATE INDEX IF NOT EXISTS idx_predictions_risk_level ON public.predictions(risk_level);
CREATE INDEX IF NOT EXISTS idx_predictions_created_at ON public.predictions(created_at DESC);

CREATE INDEX IF NOT EXISTS idx_bulk_uploads_user_id ON public.bulk_uploads(user_id);
CREATE INDEX IF NOT EXISTS idx_bulk_uploads_created_at ON public.bulk_uploads(created_at DESC);
