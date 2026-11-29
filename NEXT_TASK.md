# NEXT_TASK: Phase 5 — Supabase Database & Auth Integration

## Current Task
Create the database schema, security policies, and authentication verification linking Supabase PostgreSQL and Supabase Auth with FastAPI and the React frontend.

## Acceptance Criteria
1. PostgreSQL Schema Migrations in `supabase/migrations/`:
   - `001_initial_schema.sql`: Table definitions for `profiles`, `customers`, `predictions`, `prediction_items`, `model_registry`.
   - `002_rls_policies.sql`: Row-Level Security policies allowing user-isolated predictions and public/role-based reads.
2. Backend Supabase Integration:
   - FastAPI dependency to verify incoming Bearer JWT tokens from Supabase Auth (`app/core/auth.py`).
   - Secure database repository connecting through Supabase Python client or SQLAlchemy.
3. Frontend Supabase Auth:
   - Configure `@supabase/supabase-js` client in `frontend/src/services/supabaseClient.js`.
   - Wire `authService.js` to real Supabase Auth methods (`signInWithPassword`, `signUp`, `resetPasswordForEmail`).
   - Verify active session token forwarding in Axios request interceptor (`frontend/src/services/api.js`).
4. Verification:
   - Validate migration syntax.
   - Run backend tests with mock and live auth headers.
