import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import AppLayout from './components/layout/AppLayout';
import Dashboard from './pages/Dashboard';
import PhasePlaceholder from './pages/PhasePlaceholder';

const ROUTES = [
  {
    path: '/customers',
    title: 'Customers',
    subtitle: 'Customer directory, search, filtering, and risk classification',
    phase: 'Phase 2 / 5 / 6',
    description:
      'Paginated customer records, historical churn labels, search, sorting, and customer detail views will be implemented in Phases 2, 5, and 6.',
  },
  {
    path: '/predict',
    title: 'Churn Prediction',
    subtitle: 'Individual customer churn probability & retention recommendations',
    phase: 'Phase 2 / 4 / 6',
    description:
      'Structured individual customer prediction form wired to the FastAPI scikit-learn pipeline and Supabase prediction history.',
  },
  {
    path: '/bulk-analysis',
    title: 'Bulk Analysis',
    subtitle: 'Batch CSV churn scoring, validation, and export',
    phase: 'Phase 2 / 4 / 6',
    description:
      'Drag-and-drop CSV upload, schema validation, row-level rejection reporting, batch ML scoring, and CSV export.',
  },
  {
    path: '/analytics',
    title: 'Analytics',
    subtitle: 'Historical churn segmentation and aggregated insights',
    phase: 'Phase 2 / 4 / 6',
    description:
      'Customer segmentation by tenure, contract type, monthly charges, internet service, and payment method with data-derived insights.',
  },
  {
    path: '/model-insights',
    title: 'Model Insights',
    subtitle: 'Evaluation metrics, model comparison, and feature attribution',
    phase: 'Phase 3 / 4 / 6',
    description:
      'Stratified holdout metrics, confusion matrix, model selection comparison, and feature importance derived from the trained pipeline.',
  },
  {
    path: '/history',
    title: 'Prediction History',
    subtitle: 'Audit log of individual and bulk churn predictions',
    phase: 'Phase 2 / 5 / 6',
    description:
      'Filterable and paginated prediction audit records persisted per authenticated user in Supabase PostgreSQL.',
  },
  {
    path: '/settings',
    title: 'Settings',
    subtitle: 'Account preferences and configurable risk thresholds',
    phase: 'Phase 2 / 5',
    description:
      'User profile details, password reset, risk threshold configuration, and session management.',
  },
];

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Navigate to="/dashboard" replace />} />
        <Route
          path="/dashboard"
          element={
            <AppLayout
              title="Dashboard"
              subtitle="Telecom Customer Churn Intelligence Overview"
            >
              <Dashboard />
            </AppLayout>
          }
        />
        {ROUTES.map((route) => (
          <Route
            key={route.path}
            path={route.path}
            element={
              <AppLayout title={route.title} subtitle={route.subtitle}>
                <PhasePlaceholder
                  title={route.title}
                  phase={route.phase}
                  description={route.description}
                />
              </AppLayout>
            }
          />
        ))}
        <Route path="*" element={<Navigate to="/dashboard" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
