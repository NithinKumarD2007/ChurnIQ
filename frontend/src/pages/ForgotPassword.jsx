import { useState } from 'react';
import { Activity, Mail } from 'lucide-react';
import { Link } from 'react-router-dom';
import ErrorBanner from '../components/common/ErrorBanner';
import FormField from '../components/forms/FormField';
import { useAuth } from '../context/AuthContext';
import { isValidEmail } from '../utils/validators';

export default function ForgotPassword() {
  const { requestPasswordReset, loading } = useAuth();
  const [email, setEmail] = useState('');
  const [emailError, setEmailError] = useState('');
  const [submitError, setSubmitError] = useState('');
  const [successMessage, setSuccessMessage] = useState('');

  async function handleSubmit(event) {
    event.preventDefault();
    setEmailError('');
    setSubmitError('');
    setSuccessMessage('');

    if (!isValidEmail(email)) {
      setEmailError('Enter a valid email address.');
      return;
    }

    try {
      await requestPasswordReset({ email });
      setSuccessMessage('If an account exists for this email, a reset link has been dispatched.');
    } catch (err) {
      setSubmitError(err?.message || 'Unable to send password reset email.');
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
          <h1 className="auth-title">Reset your password</h1>
          <p className="auth-subtitle">
            Enter your account email to receive a Supabase password reset link
          </p>
        </div>

        <ErrorBanner title="Password reset notice" message={submitError} />

        {successMessage && (
          <div className="notice-banner success" role="status">
            <span>{successMessage}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} noValidate style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <FormField id="reset-email" label="Account Email" required error={emailError}>
            <input
              id="reset-email"
              type="email"
              className={`form-input ${emailError ? 'has-error' : ''}`}
              placeholder="analyst@telecom.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="email"
            />
          </FormField>

          <button type="submit" className="btn btn-primary" disabled={loading} style={{ width: '100%' }}>
            <Mail size={16} />
            <span>{loading ? 'Sending link...' : 'Send Reset Link'}</span>
          </button>
        </form>

        <div className="auth-links">
          <Link to="/login">Back to sign in</Link>
          <Link to="/register">Create an account</Link>
        </div>
      </div>
    </div>
  );
}
