import { useState } from 'react';
import { Eye, EyeOff, LogOut, Mail, Save, Shield, User } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import Card from '../components/common/Card';
import ErrorBanner from '../components/common/ErrorBanner';
import FormField from '../components/forms/FormField';
import StatusBadge from '../components/common/StatusBadge';
import { useAuth } from '../context/AuthContext';
import { DEFAULT_RISK_THRESHOLDS } from '../utils/constants';
import { isValidEmail } from '../utils/validators';

export default function Settings() {
  const navigate = useNavigate();
  const { user, logout, requestPasswordReset, authConfigured } = useAuth();

  // Profile
  const fullName = user?.user_metadata?.full_name || user?.full_name || '';
  const [displayName, setDisplayName] = useState(fullName);
  const [profileMsg, setProfileMsg] = useState('');

  // Password reset
  const [resetEmail, setResetEmail] = useState(user?.email || '');
  const [resetEmailError, setResetEmailError] = useState('');
  const [resetLoading, setResetLoading] = useState(false);
  const [resetMsg, setResetMsg] = useState('');

  // Risk thresholds
  const [thresholdHigh, setThresholdHigh] = useState(
    String(DEFAULT_RISK_THRESHOLDS.high)
  );
  const [thresholdMedium, setThresholdMedium] = useState(
    String(DEFAULT_RISK_THRESHOLDS.medium)
  );
  const [thresholdError, setThresholdError] = useState('');
  const [thresholdMsg, setThresholdMsg] = useState('');

  async function handlePasswordReset(e) {
    e.preventDefault();
    setResetEmailError('');
    setResetMsg('');
    if (!isValidEmail(resetEmail)) {
      setResetEmailError('Enter a valid email address.');
      return;
    }
    setResetLoading(true);
    try {
      await requestPasswordReset({ email: resetEmail });
      setResetMsg('Password reset email dispatched. Check your inbox.');
    } catch (err) {
      setResetMsg(err?.message || 'Password reset unavailable until Phase 5 Supabase integration.');
    } finally {
      setResetLoading(false);
    }
  }

  function handleSaveThresholds(e) {
    e.preventDefault();
    setThresholdError('');
    setThresholdMsg('');
    const high = parseFloat(thresholdHigh);
    const medium = parseFloat(thresholdMedium);
    if (Number.isNaN(high) || high <= 0 || high >= 1) {
      setThresholdError('High risk threshold must be strictly between 0 and 1 (e.g. 0.70).');
      return;
    }
    if (Number.isNaN(medium) || medium <= 0 || medium >= 1) {
      setThresholdError('Medium risk threshold must be strictly between 0 and 1 (e.g. 0.40).');
      return;
    }
    if (medium >= high) {
      setThresholdError('Medium risk threshold must be strictly less than the High risk threshold (0 < Medium < High < 1).');
      return;
    }
    try {
      localStorage.setItem(
        'churniq_risk_thresholds',
        JSON.stringify({ high, medium })
      );
    } catch {
      // Ignore storage errors
    }
    setThresholdMsg(
      `Thresholds saved (High ≥ ${(high * 100).toFixed(0)}%, Medium ≥ ${(medium * 100).toFixed(0)}%).`
    );
  }

  function handleResetThresholds() {
    setThresholdHigh(String(DEFAULT_RISK_THRESHOLDS.high));
    setThresholdMedium(String(DEFAULT_RISK_THRESHOLDS.medium));
    setThresholdError('');
    setThresholdMsg('Thresholds reset to defaults (High ≥ 70%, Medium ≥ 40%).');
    try {
      localStorage.setItem(
        'churniq_risk_thresholds',
        JSON.stringify({
          high: DEFAULT_RISK_THRESHOLDS.high,
          medium: DEFAULT_RISK_THRESHOLDS.medium,
        })
      );
    } catch {
      // Ignore storage errors
    }
  }

  async function handleLogout() {
    await logout();
    navigate('/login');
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      <div className="page-header">
        <div>
          <h2 className="page-header-title">Settings</h2>
          <p className="page-header-subtitle">
            Account preferences, password management, and risk classification thresholds
          </p>
        </div>
      </div>

      {/* Account Status */}
      <Card
        title="Account Status"
        subtitle="Authentication and workspace session information"
        action={
          <StatusBadge variant={authConfigured ? 'success' : 'neutral'}>
            {authConfigured ? 'Supabase Auth Active' : 'Auth Pending Phase 5'}
          </StatusBadge>
        }
      >
        <div className="kv-grid">
          <div className="kv-item">
            <span className="kv-label">Display Name</span>
            <span className="kv-value">{fullName || 'Preview User'}</span>
          </div>
          <div className="kv-item">
            <span className="kv-label">Email</span>
            <span className="kv-value">{user?.email || 'Not authenticated'}</span>
          </div>
          <div className="kv-item">
            <span className="kv-label">Account Type</span>
            <span className="kv-value">Workspace Analyst</span>
          </div>
          <div className="kv-item">
            <span className="kv-label">Session</span>
            <span className="kv-value">{user ? 'Active' : 'Preview Mode'}</span>
          </div>
        </div>
      </Card>

      <div className="grid-2">
        {/* Profile Update */}
        <Card title="Profile" subtitle="Update your display name">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setProfileMsg('Profile update will be available after Phase 5 Supabase integration.');
            }}
            style={{ display: 'flex', flexDirection: 'column', gap: 14 }}
          >
            <FormField id="settings-name" label="Display Name">
              <input
                id="settings-name"
                type="text"
                className="form-input"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="Your full name"
              />
            </FormField>
            {profileMsg && (
              <div className="notice-banner info">
                <span style={{ fontSize: '0.825rem' }}>{profileMsg}</span>
              </div>
            )}
            <button type="submit" className="btn btn-secondary" style={{ alignSelf: 'flex-start' }}>
              <User size={15} />
              <span>Save Profile</span>
            </button>
          </form>
        </Card>

        {/* Password Reset */}
        <Card title="Password Reset" subtitle="Send a Supabase password reset email">
          <form onSubmit={handlePasswordReset} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <FormField id="settings-reset-email" label="Account Email" error={resetEmailError}>
              <input
                id="settings-reset-email"
                type="email"
                className={`form-input ${resetEmailError ? 'has-error' : ''}`}
                value={resetEmail}
                onChange={(e) => setResetEmail(e.target.value)}
                placeholder="analyst@telecom.com"
              />
            </FormField>
            {resetMsg && (
              <div className={`notice-banner ${resetMsg.includes('dispatched') ? 'success' : 'info'}`}>
                <span style={{ fontSize: '0.825rem' }}>{resetMsg}</span>
              </div>
            )}
            <button
              type="submit"
              className="btn btn-secondary"
              disabled={resetLoading}
              style={{ alignSelf: 'flex-start' }}
            >
              <Mail size={15} />
              <span>{resetLoading ? 'Sending...' : 'Send Reset Link'}</span>
            </button>
          </form>
        </Card>
      </div>

      {/* Risk Thresholds */}
      <Card
        title="Risk Classification Thresholds"
        subtitle="Define probability boundaries for High / Medium / Low churn risk categories"
      >
        <form onSubmit={handleSaveThresholds} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div className="form-grid-2">
            <FormField
              id="threshold-high"
              label="High Risk Threshold"
              hint="Probability ≥ this value → High Risk (default: 0.70)"
              error={thresholdError}
            >
              <input
                id="threshold-high"
                type="number"
                step="0.01"
                min="0.01"
                max="1.00"
                className={`form-input ${thresholdError ? 'has-error' : ''}`}
                value={thresholdHigh}
                onChange={(e) => setThresholdHigh(e.target.value)}
              />
            </FormField>
            <FormField
              id="threshold-medium"
              label="Medium Risk Threshold"
              hint="Probability ≥ this value and < High → Medium Risk (default: 0.40)"
            >
              <input
                id="threshold-medium"
                type="number"
                step="0.01"
                min="0.01"
                max="0.99"
                className="form-input"
                value={thresholdMedium}
                onChange={(e) => setThresholdMedium(e.target.value)}
              />
            </FormField>
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
            {(() => {
              const highVal = parseFloat(thresholdHigh);
              const medVal = parseFloat(thresholdMedium);
              const valid =
                !Number.isNaN(highVal) &&
                !Number.isNaN(medVal) &&
                medVal > 0 &&
                medVal < highVal &&
                highVal < 1;
              if (!valid) {
                return (
                  <StatusBadge variant="danger">
                    Invalid thresholds — must satisfy 0 &lt; Medium &lt; High &lt; 1
                  </StatusBadge>
                );
              }
              return (
                <>
                  <StatusBadge variant="danger">High Risk ≥ {(highVal * 100).toFixed(0)}%</StatusBadge>
                  <StatusBadge variant="warning">Medium Risk ≥ {(medVal * 100).toFixed(0)}%</StatusBadge>
                  <StatusBadge variant="success">Low Risk &lt; {(medVal * 100).toFixed(0)}%</StatusBadge>
                </>
              );
            })()}
          </div>

          {thresholdMsg && (
            <div className="notice-banner info">
              <span style={{ fontSize: '0.825rem' }}>{thresholdMsg}</span>
            </div>
          )}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
            <button type="submit" className="btn btn-primary">
              <Save size={15} />
              <span>Save Thresholds</span>
            </button>
            <button type="button" className="btn btn-secondary" onClick={handleResetThresholds}>
              Reset to Default
            </button>
          </div>
        </form>
      </Card>

      {/* Danger Zone */}
      <Card
        title="Session"
        subtitle="Sign out of your ChurnIQ workspace"
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
          <div>
            <div style={{ fontWeight: 500, fontSize: '0.875rem' }}>Sign Out</div>
            <div style={{ fontSize: '0.8rem', color: 'var(--color-text-secondary)', marginTop: 4 }}>
              You will be redirected to the login page. Unsaved data will be lost.
            </div>
          </div>
          <button
            type="button"
            className="btn btn-secondary"
            style={{ color: 'var(--color-risk-high)', borderColor: 'var(--color-risk-high)' }}
            onClick={handleLogout}
          >
            <LogOut size={15} />
            <span>Sign Out</span>
          </button>
        </div>
      </Card>
    </div>
  );
}
