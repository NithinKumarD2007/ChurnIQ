import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import AppLayout from './components/layout/AppLayout';
import ProtectedRoute from './components/layout/ProtectedRoute';

// Auth pages (no layout shell)
import Login from './pages/Login';
import Register from './pages/Register';
import ForgotPassword from './pages/ForgotPassword';

// App pages (inside AppLayout)
import Dashboard from './pages/Dashboard';
import Customers from './pages/Customers';
import CustomerDetails from './pages/CustomerDetails';
import Prediction from './pages/Prediction';
import BulkAnalysis from './pages/BulkAnalysis';
import Analytics from './pages/Analytics';
import ModelInsights from './pages/ModelInsights';
import PredictionHistory from './pages/PredictionHistory';
import Settings from './pages/Settings';

function AppPage({ title, subtitle, children }) {
  return (
    <ProtectedRoute>
      <AppLayout title={title} subtitle={subtitle}>
        {children}
      </AppLayout>
    </ProtectedRoute>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        {/* Public auth routes */}
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />
        <Route path="/forgot-password" element={<ForgotPassword />} />

        {/* Root redirect */}
        <Route path="/" element={<Navigate to="/dashboard" replace />} />

        {/* Protected app routes */}
        <Route
          path="/dashboard"
          element={
            <AppPage title="Dashboard" subtitle="Telecom Customer Churn Intelligence Overview">
              <Dashboard />
            </AppPage>
          }
        />
        <Route
          path="/customers"
          element={
            <AppPage title="Customers" subtitle="Customer directory, search, filtering and risk classification">
              <Customers />
            </AppPage>
          }
        />
        <Route
          path="/customers/:customerId"
          element={
            <AppPage title="Customer Details" subtitle="Account profile, subscription services and prediction history">
              <CustomerDetails />
            </AppPage>
          }
        />
        <Route
          path="/predict"
          element={
            <AppPage title="Churn Prediction" subtitle="Individual customer churn probability and retention recommendations">
              <Prediction />
            </AppPage>
          }
        />
        <Route
          path="/bulk-analysis"
          element={
            <AppPage title="Bulk Analysis" subtitle="Batch CSV churn scoring, validation and export">
              <BulkAnalysis />
            </AppPage>
          }
        />
        <Route
          path="/analytics"
          element={
            <AppPage title="Analytics" subtitle="Historical churn segmentation and aggregated pattern insights">
              <Analytics />
            </AppPage>
          }
        />
        <Route
          path="/model-insights"
          element={
            <AppPage title="Model Insights" subtitle="Evaluation metrics, model comparison and feature attribution">
              <ModelInsights />
            </AppPage>
          }
        />
        <Route
          path="/history"
          element={
            <AppPage title="Prediction History" subtitle="Audit log of individual and bulk churn predictions">
              <PredictionHistory />
            </AppPage>
          }
        />
        <Route
          path="/settings"
          element={
            <AppPage title="Settings" subtitle="Account preferences and configurable risk thresholds">
              <Settings />
            </AppPage>
          }
        />

        {/* Catch-all */}
        <Route path="*" element={<Navigate to="/dashboard" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
