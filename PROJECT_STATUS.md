# ChurnIQ — Project Status

**Current Phase:** Phase 2 — Frontend Development (In Progress — ~65% complete)
**Latest Git Commit:** `f405b74` — `chore: complete phase 1 initialization and design system`
**Last Inspection:** 2026-11-29 20:25 IST
**Last Updated:** 2026-11-29

> **Note:** Significant Phase 2 work was done after the last commit. All files below are present on disk (modified or untracked) but have not yet been committed to Git. They are **preserved and intact** — the Vite production build passes clean (✓ 2,257 modules, exit 0).

---

## ✅ Completed — Phase 1

- [x] Git repository initialized on `main` branch
- [x] `.gitignore`, `LICENSE` (MIT), `.env.example`, `README.md`
- [x] Repository layout: `frontend/`, `backend/`, `supabase/migrations/`
- [x] React + Vite project scaffolded (`package.json`, `vite.config.js`, `index.html`) — 131 npm packages installed
- [x] CSS design system: `tokens.css` (color tokens, typography, layout vars), `global.css` (full component classes)
- [x] FastAPI backend: `app/main.py`, `app/core/config.py`, `app/core/logging.py`, `app/api/routes/health.py`, `Dockerfile`, `requirements.txt`
- [x] CORS middleware, centralized exception handler, structured logging, pydantic-settings config
- [x] `GET /health` → HTTP 200 (live-verified with Uvicorn + `Invoke-WebRequest`)
- [x] `GET /docs` → HTTP 200 (Swagger UI live)
- [x] `pytest tests/test_health.py` → 1 passed (using `httpx.ASGITransport`)
- [x] Vite production build: `npm run build` → exit 0

---

## 🔄 In Progress — Phase 2 (Frontend Development)

### ✅ Done (uncommitted — present on disk)

**Design System & Layout (modified from Phase 1)**
- [x] `global.css` — fully expanded: auth layout, page headers, tables, forms, dropzone, pagination, notice banners, state boxes, spinner animation, responsive breakpoints (960px, 1120px, 600px)
- [x] `tokens.css` — unchanged (complete from Phase 1)

**Common Reusable Components (new)**
- [x] `components/common/LoadingState.jsx` — spinner + ARIA live region
- [x] `components/common/EmptyState.jsx` — icon, title, description, action slot
- [x] `components/common/ErrorBanner.jsx` — alert with retry button, variants (error/warning/success/info)
- [x] `components/common/StatCard.jsx` — KPI card with icon, value, badge, meta line
- [x] `components/common/Pagination.jsx` — prev/next + "X of Y" display
- [x] `components/common/StatusBadge.jsx` — pill badge (success/warning/danger/neutral/primary)
- [x] `components/common/Card.jsx` — surface card with header/subtitle/action slots

**Chart Components (new)**
- [x] `components/charts/BarMetricChart.jsx` — Recharts `BarChart` with CartesianGrid, Tooltip, Legend, empty state
- [x] `components/charts/DonutDistributionChart.jsx` — Recharts `PieChart` donut, Cell-coloured, empty state

**Form Components (new)**
- [x] `components/forms/FormField.jsx` — label, required indicator, error message, hint text

**Table Components (new)**
- [x] `components/tables/DataTable.jsx` — sortable headers, clickable rows, Pagination, empty/loading states

**Layout Components (modified/new)**
- [x] `components/layout/Sidebar.jsx` — 8-route sidebar, section labels, responsive, collapse backdrop
- [x] `components/layout/TopNav.jsx` — search bar (routes to `/customers?search=`), notification dropdown, profile menu, auth-aware display
- [x] `components/layout/AppLayout.jsx` — shell with sidebar + topnav + demo-mode info banner
- [x] `components/layout/ProtectedRoute.jsx` — guards routes when Supabase Auth is configured; in Phase 2 pre-Supabase mode, allows UI preview without fake localStorage auth

**Auth & Context (new)**
- [x] `context/AuthContext.jsx` — `AuthProvider` + `useAuth` hook; login/register/logout/passwordReset actions; Supabase-ready stub (Phase 5 wire-up)
- [x] `services/authService.js` — `isSupabaseConfigured()`, `signInWithEmail`, `signUpWithEmail`, `sendPasswordReset` stubs with clear Phase-5 error messages

**Services (new — modular API layer)**
- [x] `services/api.js` — Axios client, `registerAccessTokenProvider`, `extractApiError` with 404/network differentiation
- [x] `services/dashboardService.js` — `getDashboardSummary`, `getChurnDistribution`, `getRiskDistribution`
- [x] `services/customerService.js` — `listCustomers`, `getCustomerDetails`, `getCustomerPredictions`
- [x] `services/predictionService.js` — `predictSingleCustomer`, `predictBulkCsv`, `listPredictionHistory`, `getPredictionDetail`
- [x] `services/analyticsService.js` — `getChurnAnalytics`, `getCustomerSegments`
- [x] `services/modelService.js` — `getModelInfo`, `getModelMetrics`, `getModelFeatures`

**Utilities (new)**
- [x] `utils/constants.js` — `RISK_COLORS`, `CHART_COLORS`, `TELCO_OPTIONS`, `REQUIRED_BULK_COLUMNS`, `INITIAL_PREDICTION_FORM`
- [x] `utils/formatters.js` — `formatPercent`, `formatCurrency`, `formatNumber`, `formatDateTime`, `getRiskVariant`
- [x] `utils/validators.js` — `validateLoginForm`, `validateRegisterForm`, `validatePredictionForm`, `isValidEmail`
- [x] `utils/csvUtils.js` — `parseAndValidateCsv` (quoted-value parser, column validation, row errors), `buildSampleCsvContent`, `exportRecordsToCsv`
- [x] `hooks/useApiResource.js` — generic `useApiResource(fetcher, deps)` hook with loading/error/reload

**Auth Pages (new)**
- [x] `pages/Login.jsx` — email, password (show/hide), remember-session, form validation, Supabase-pending notice, links to register/forgot-password
- [x] `pages/Register.jsx` — full name, email, password (show/hide), confirm password, validation, success state
- [x] `pages/ForgotPassword.jsx` — email input, Supabase reset trigger, success/error states

**Application Pages (new)**
- [x] `pages/Dashboard.jsx` — 6 KPI StatCards, 6 Recharts (donut distributions A/B, bar charts C/D/E/F), date filter, refresh, onboarding empty state; NO hardcoded values
- [x] `pages/Customers.jsx` — paginated DataTable, search by customer ID (syncs with URL `?search=`), 3 filters (churn status, contract, risk), 2 sortable columns (tenure, monthly charges), "View" button per row
- [x] `pages/CustomerDetails.jsx` — customer info, subscription, billing, latest prediction KV grids, previous predictions DataTable; ArrowLeft breadcrumb back to `/customers`
- [x] `pages/Prediction.jsx` — full 20-field form across 3 sections (Customer Info, Subscription, Billing), field validation, `POST /api/predict` integration, probability bar with risk colour, contributing features list, retention actions list, model disclaimer

### ❌ Not Yet Built (remaining Phase 2)

- [ ] `pages/BulkAnalysis.jsx` — drag-and-drop dropzone, CSV upload, validation preview, results table, export
- [ ] `pages/Analytics.jsx` — segmentation charts, churn-by-X bar charts, rule-based insight panels, filters
- [ ] `pages/ModelInsights.jsx` — model info card, evaluation metrics table, confusion matrix, feature importance chart, model comparison
- [ ] `pages/PredictionHistory.jsx` — paginated history table, search, date filter, risk filter, detail view
- [ ] `pages/Settings.jsx` — user profile, password reset, risk threshold inputs, logout
- [ ] `App.jsx` — needs updating: currently uses `PhasePlaceholder` for all routes except Dashboard; must wire in all new page components + auth routes

---

## ⏳ Pending — Phases 3–8

- **Phase 3 — ML Pipeline:** IBM Telco dataset download, `ColumnTransformer` + stratified pipeline, Logistic Regression vs Random Forest evaluation, `.joblib` artifact, documented metrics
- **Phase 4 — Backend API:** Pydantic schemas, inference service, dashboard/customers/predictions/analytics/model endpoints, bulk CSV processing, Supabase JWT verification
- **Phase 5 — Supabase Integration:** PostgreSQL schema (5 tables), RLS policies, Supabase Auth wire-up replacing stubs in `authService.js`
- **Phase 6 — Full-Stack Integration:** Live end-to-end: predictions, customer persistence, analytics from real data
- **Phase 7 — Testing:** Expand pytest, ML pipeline tests, responsive/error-state checks
- **Phase 8 — Deployment & Docs:** Vercel, Render, Supabase production, complete `README.md` with screenshots

---

## 🐛 Known Issues / Notes

- `App.jsx` still uses `PhasePlaceholder` for 7 routes — must be updated to use new page components and add auth routes (`/login`, `/register`, `/forgot-password`, `/customers/:id`)
- `frontend/src/main.jsx` does not yet wrap `<App>` in `<AuthProvider>` — must be added when `App.jsx` is updated
- Backend venv uses `--system-site-packages`; all requirements satisfied from system Python
- Sandbox blocks loopback sockets — run `pytest` and dev servers outside sandbox (bypass mode)
- Vite warns about chunk size (669 KB); acceptable for Phase 2, can code-split in Phase 7
