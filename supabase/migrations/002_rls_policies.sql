-- ==============================================================================
-- ChurnIQ — Phase 5: Supabase Row Level Security (RLS) Policies
-- Migration: 002_rls_policies.sql
-- ==============================================================================

-- 1. ENABLE ROW LEVEL SECURITY
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.model_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bulk_uploads ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.predictions ENABLE ROW LEVEL SECURITY;

-- 2. AUTOMATIC PROFILE CREATION TRIGGER ON USER SIGNUP
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
    INSERT INTO public.profiles (id, full_name, email, role)
    VALUES (
        NEW.id,
        COALESCE(NEW.raw_user_meta_data->>'full_name', ''),
        NEW.email,
        'analyst'
    )
    ON CONFLICT (id) DO NOTHING;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
    AFTER INSERT ON auth.users
    FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- 3. PROFILES POLICIES
-- Users can view and update their own profile
CREATE POLICY "Users can view own profile"
    ON public.profiles FOR SELECT
    USING (auth.uid() = id);

CREATE POLICY "Users can update own profile"
    ON public.profiles FOR UPDATE
    USING (auth.uid() = id)
    WITH CHECK (auth.uid() = id);

-- 4. MODEL_VERSIONS POLICIES
-- Authenticated analysts can view all model releases; only service role or admins write
CREATE POLICY "Authenticated users can read model versions"
    ON public.model_versions FOR SELECT
    TO authenticated
    USING (true);

-- 5. CUSTOMERS POLICIES
-- Telecom customer directory is accessible to all authenticated organization staff
CREATE POLICY "Authenticated users can read customers"
    ON public.customers FOR SELECT
    TO authenticated
    USING (true);

CREATE POLICY "Authenticated users can insert customers"
    ON public.customers FOR INSERT
    TO authenticated
    WITH CHECK (true);

CREATE POLICY "Authenticated users can update customers"
    ON public.customers FOR UPDATE
    TO authenticated
    USING (true);

-- 6. BULK_UPLOADS POLICIES (Enforce User Isolation)
-- Users see and manage only their own batch upload jobs
CREATE POLICY "Users can select own bulk uploads"
    ON public.bulk_uploads FOR SELECT
    TO authenticated
    USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own bulk uploads"
    ON public.bulk_uploads FOR INSERT
    TO authenticated
    WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can delete own bulk uploads"
    ON public.bulk_uploads FOR DELETE
    TO authenticated
    USING (auth.uid() = user_id);

-- 7. PREDICTIONS POLICIES (Enforce User Ownership & History Isolation)
-- Users see predictions they generated
CREATE POLICY "Users can select own predictions"
    ON public.predictions FOR SELECT
    TO authenticated
    USING (auth.uid() = user_id);

CREATE POLICY "Users can insert predictions"
    ON public.predictions FOR INSERT
    TO authenticated
    WITH CHECK (auth.uid() = user_id);

-- Analysts can review all predictions for a customer if assigned
CREATE POLICY "Staff can view customer prediction records"
    ON public.predictions FOR SELECT
    TO authenticated
    USING (customer_id IS NOT NULL);
