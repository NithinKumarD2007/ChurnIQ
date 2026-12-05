# NEXT_TASK: Live Cloud Deployment & Post-Deploy Verification

## Current Task
Commit and push the verified ChurnIQ repository, deploy the backend to Render and frontend to Vercel, and verify all live production workflows.

## Acceptance Criteria
1. **Git Commit & Push**:
   - Review `git status` and commit Phases 5–8 changes (confirming `.env` files are excluded).
2. **Render + Vercel + Supabase Live Setup**:
   - Deploy `render.yaml` backend service and configure `CORS_ORIGINS`, `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_JWT_SECRET`, and `DATABASE_URL`.
   - Deploy `frontend/` to Vercel and configure `VITE_API_BASE_URL`, `VITE_SUPABASE_URL`, and `VITE_SUPABASE_ANON_KEY`.
   - Add the live Vercel URL to Supabase Auth URL Configuration.
3. **Live Production Verification**:
   - Verify signup/login, dashboard KPIs, single & bulk CSV prediction, prediction history, logout/protected routes, and add live screenshots to `README.md`.
