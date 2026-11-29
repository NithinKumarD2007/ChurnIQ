import { useEffect, useState } from 'react';
import { RefreshCw, Server, ShieldCheck } from 'lucide-react';
import Card from '../components/common/Card';
import StatusBadge from '../components/common/StatusBadge';
import { fetchHealthStatus } from '../services/api';

export default function Dashboard() {
  const [health, setHealth] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  async function checkBackend() {
    setLoading(true);
    setError('');
    try {
      const data = await fetchHealthStatus();
      setHealth(data);
    } catch (err) {
      setHealth(null);
      setError(err?.message || 'Unable to reach FastAPI backend.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    checkBackend();
  }, []);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      <Card
        title="Platform Initialization Status"
        subtitle="Phase 1 verification of the ChurnIQ React shell, design tokens, and FastAPI backend connectivity"
        action={
          <button type="button" className="btn btn-secondary" onClick={checkBackend} disabled={loading}>
            <RefreshCw size={15} />
            <span>{loading ? 'Checking...' : 'Check API'}</span>
          </button>
        }
      >
        <div className="grid-2">
          <div
            style={{
              padding: 16,
              borderRadius: 'var(--radius-md)',
              border: '1px solid var(--color-border)',
              backgroundColor: 'var(--color-surface-muted)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontWeight: 600, fontSize: '0.875rem' }}>
                <Server size={16} />
                FastAPI Backend Health
              </span>
              {loading ? (
                <StatusBadge variant="neutral">Checking</StatusBadge>
              ) : health?.status === 'ok' ? (
                <StatusBadge variant="success">Connected</StatusBadge>
              ) : (
                <StatusBadge variant="danger">Unreachable</StatusBadge>
              )}
            </div>
            {health && (
              <div style={{ fontSize: '0.825rem', color: 'var(--color-text-secondary)', lineHeight: 1.6 }}>
                <div>Service: <strong>{health.service}</strong></div>
                <div>Environment: <strong>{health.environment}</strong></div>
                <div>Version: <strong>{health.version}</strong></div>
              </div>
            )}
            {error && (
              <div style={{ fontSize: '0.825rem', color: 'var(--color-risk-high)', marginTop: 4 }}>
                {error}
              </div>
            )}
          </div>

          <div
            style={{
              padding: 16,
              borderRadius: 'var(--radius-md)',
              border: '1px solid var(--color-border)',
              backgroundColor: 'var(--color-surface-muted)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontWeight: 600, fontSize: '0.875rem' }}>
                <ShieldCheck size={16} />
                Design System Tokens
              </span>
              <StatusBadge variant="success">Active</StatusBadge>
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 10 }}>
              <StatusBadge variant="danger">High Risk (&ge; 0.70)</StatusBadge>
              <StatusBadge variant="warning">Medium Risk (0.40 - 0.69)</StatusBadge>
              <StatusBadge variant="success">Low Risk (&lt; 0.40)</StatusBadge>
            </div>
            <p style={{ margin: '10px 0 0', fontSize: '0.8rem', color: 'var(--color-text-secondary)' }}>
              Dashboard KPIs and Recharts analytics will populate from real Supabase records and ML predictions in Phases 3–6.
            </p>
          </div>
        </div>
      </Card>
    </div>
  );
}
