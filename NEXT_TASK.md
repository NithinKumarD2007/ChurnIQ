# NEXT_TASK: Redeploy Auth Fix & Configure Production CORS / SMTP

## Current Task
Commit and push the production authentication fixes, update Render `CORS_ORIGINS`, confirm existing Supabase users (or configure custom SMTP), and verify end-to-end production login and protected API calls.

## Acceptance Criteria
1. **Render Configuration**:
   - Set `CORS_ORIGINS=https://churn-iq-two.vercel.app` on Render (`churniq-api-17r5`).
2. **Supabase Auth**:
   - Confirm existing test user(s) in **Supabase Dashboard → Authentication → Users** (or configure custom SMTP to remove the built-in hourly email rate limit).
   - Ensure `https://churn-iq-two.vercel.app` and `https://churn-iq-two.vercel.app/login` are in **Authentication → URL Configuration**.
3. **Redeploy & Verify**:
   - Redeploy Vercel (`churn-iq-two`) and Render (`churniq-api-17r5`).
   - Verify sign-in with confirmed account, session refresh, `/api/auth/me`, dashboard, prediction, history, and logout.
