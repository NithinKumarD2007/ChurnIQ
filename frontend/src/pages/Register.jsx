import { useRef, useState } from 'react';
import { Activity, Eye, EyeOff, UserPlus } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import ErrorBanner from '../components/common/ErrorBanner';
import FormField from '../components/forms/FormField';
import { useAuth } from '../context/AuthContext';
import { validateRegisterForm } from '../utils/validators';

export default function Register() {
  const navigate = useNavigate();
  const { register, loading } = useAuth();
  const submittingRef = useRef(false);

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [fieldErrors, setFieldErrors] = useState({});
  const [submitError, setSubmitError] = useState('');
  const [successMessage, setSuccessMessage] = useState('');

  async function handleSubmit(event) {
    event.preventDefault();
    if (submittingRef.current || loading) return;
    setSubmitError('');
    setSuccessMessage('');

    const errors = validateRegisterForm({
      fullName,
      email,
      password,
      confirmPassword,
    });
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;

    submittingRef.current = true;
    try {
      const result = await register({ fullName, email: email.trim(), password });
      if (result?.session) {
        navigate('/dashboard');
        return;
      }
      setSuccessMessage(
        'Account created. Check your inbox (and spam folder) for the Supabase confirmation link before signing in.'
      );
    } catch (err) {
      setSubmitError(err?.message || 'Unable to create account.');
    } finally {
      submittingRef.current = false;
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
          <h1 className="auth-title">Create your account</h1>
          <p className="auth-subtitle">
            Register to access Telecom Churn Intelligence tools
          </p>
        </div>

        <ErrorBanner title="Registration notice" message={submitError} />

        {successMessage && (
          <div className="notice-banner success" role="status">
            <span>{successMessage}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} noValidate style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <FormField id="reg-name" label="Full Name" required error={fieldErrors.fullName}>
            <input
              id="reg-name"
              type="text"
              className={`form-input ${fieldErrors.fullName ? 'has-error' : ''}`}
              placeholder="Alex Morgan"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              autoComplete="name"
            />
          </FormField>

          <FormField id="reg-email" label="Email Address" required error={fieldErrors.email}>
            <input
              id="reg-email"
              type="email"
              className={`form-input ${fieldErrors.email ? 'has-error' : ''}`}
              placeholder="analyst@telecom.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="email"
            />
          </FormField>

          <FormField
            id="reg-password"
            label="Password"
            required
            error={fieldErrors.password}
            hint="Use at least 8 characters."
          >
            <div className="password-input-wrap">
              <input
                id="reg-password"
                type={showPassword ? 'text' : 'password'}
                className={`form-input ${fieldErrors.password ? 'has-error' : ''}`}
                placeholder="Create a strong password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="new-password"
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

          <FormField
            id="reg-confirm"
            label="Confirm Password"
            required
            error={fieldErrors.confirmPassword}
          >
            <input
              id="reg-confirm"
              type={showPassword ? 'text' : 'password'}
              className={`form-input ${fieldErrors.confirmPassword ? 'has-error' : ''}`}
              placeholder="Re-enter your password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              autoComplete="new-password"
            />
          </FormField>

          <button type="submit" className="btn btn-primary" disabled={loading} style={{ width: '100%' }}>
            <UserPlus size={16} />
            <span>{loading ? 'Creating account...' : 'Create Account'}</span>
          </button>
        </form>

        <div className="auth-links">
          <span>
            Already registered? <Link to="/login">Sign in</Link>
          </span>
        </div>
      </div>
    </div>
  );
}
