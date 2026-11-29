import { useState } from 'react';
import { Activity, Eye, EyeOff, LogIn } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import ErrorBanner from '../components/common/ErrorBanner';
import FormField from '../components/forms/FormField';
import { useAuth } from '../context/AuthContext';
import { validateLoginForm } from '../utils/validators';

export default function Login() {
  const navigate = useNavigate();
  const { login, loading, authConfigured } = useAuth();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [rememberSession, setRememberSession] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [fieldErrors, setFieldErrors] = useState({});
  const [submitError, setSubmitError] = useState('');

  async function handleSubmit(event) {
    event.preventDefault();
    setSubmitError('');
    const errors = validateLoginForm({ email, password });
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;

    try {
      await login({ email, password, rememberSession });
      navigate('/dashboard');
    } catch (err) {
      setSubmitError(err?.message || 'Unable to sign in.');
    }
  }

  return (
    <div className="auth-page">
      <div className="auth-card">
        <div className="brand-mark">
          <span className="brand-icon">
            <Activity size={18} />
          </span>
          <span>ChurnIQ</span>
        </div>

        <div>
          <h1 className="auth-title">Sign in to ChurnIQ</h1>
          <p className="auth-subtitle">
            Telecom Customer Churn Intelligence Platform
          </p>
        </div>

        {!authConfigured && (
          <div className="notice-banner info">
            <span>
              Supabase Auth connects in Phase 5. Validation and form workflows are active; you can also{' '}
              <Link to="/dashboard" style={{ color: 'var(--color-primary)', fontWeight: 600 }}>
                preview the dashboard shell
              </Link>.
            </span>
          </div>
        )}

        <ErrorBanner title="Authentication notice" message={submitError} />

        <form onSubmit={handleSubmit} noValidate style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <FormField id="login-email" label="Work Email" required error={fieldErrors.email}>
            <input
              id="login-email"
              type="email"
              className={`form-input ${fieldErrors.email ? 'has-error' : ''}`}
              placeholder="analyst@telecom.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="email"
            />
          </FormField>

          <FormField id="login-password" label="Password" required error={fieldErrors.password}>
            <div className="password-input-wrap">
              <input
                id="login-password"
                type={showPassword ? 'text' : 'password'}
                className={`form-input ${fieldErrors.password ? 'has-error' : ''}`}
                placeholder="Enter your password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="current-password"
                style={{ paddingRight: 38 }}
              />
              <button
                type="button"
                className="password-toggle-btn"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
              >
                {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
          </FormField>

          <label className="checkbox-row">
            <input
              type="checkbox"
              checked={rememberSession}
              onChange={(e) => setRememberSession(e.target.checked)}
            />
            <span>Keep me signed in across browser refreshes</span>
          </label>

          <button type="submit" className="btn btn-primary" disabled={loading} style={{ width: '100%' }}>
            <LogIn size={16} />
            <span>{loading ? 'Signing in...' : 'Sign In'}</span>
          </button>
        </form>

        <div className="auth-links">
          <Link to="/forgot-password">Forgot password?</Link>
          <Link to="/register">Create an account</Link>
        </div>
      </div>
    </div>
  );
}
