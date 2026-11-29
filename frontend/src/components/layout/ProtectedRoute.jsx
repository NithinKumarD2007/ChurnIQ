import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import LoadingState from '../common/LoadingState';

export default function ProtectedRoute({ children }) {
  const { isAuthenticated, authConfigured, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="auth-page">
        <LoadingState message="Verifying session..." />
      </div>
    );
  }

  // Enforce strict redirect when Supabase Auth is configured (Phase 5+).
  // In Phase 2 pre-Supabase preview mode, allow inspecting the UI shell without fake localStorage auth.
  if (authConfigured && !isAuthenticated) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  return children;
}
