import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Percent,
  RefreshCw,
  ShieldAlert,
  Users,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import BarMetricChart from '../components/charts/BarMetricChart';
import DonutDistributionChart from '../components/charts/DonutDistributionChart';
import Card from '../components/common/Card';
import EmptyState from '../components/common/EmptyState';
import ErrorBanner from '../components/common/ErrorBanner';
import LoadingState from '../components/common/LoadingState';
import StatCard from '../components/common/StatCard';
import StatusBadge from '../components/common/StatusBadge';
import WorkspaceSelector from '../components/common/WorkspaceSelector';
import { useWorkspace } from '../context/WorkspaceContext';
import { extractApiError } from '../services/api';
import {
  getChurnDistribution,
  getDashboardSummary,
  getRiskDistribution,
} from '../services/dashboardService';
import { CHART_COLORS } from '../utils/constants';
import { formatNumber, formatPercent } from '../utils/formatters';

export default function Dashboard() {
  const { queryParams, setWorkspaceSelection } = useWorkspace();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [summary, setSummary] = useState(null);
  const [churnDist, setChurnDist] = useState(null);
  const [riskDist, setRiskDist] = useState(null);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [summaryRes, churnRes, riskRes] = await Promise.all([
        getDashboardSummary(queryParams),
        getChurnDistribution(queryParams),
        getRiskDistribution(queryParams),
      ]);
      setSummary(summaryRes);
      setChurnDist(churnRes);
      setRiskDist(riskRes);
    } catch (err) {
      setSummary(null);
      setChurnDist(null);
      setRiskDist(null);
      setError(extractApiError(err, 'Unable to load dashboard analytics.'));
    } finally {
      setLoading(false);
    }
  }, [queryParams]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const hasRecords =
    summary &&
    ((summary.total_customers ?? 0) > 0 ||
      (summary.total_predictions_performed ?? summary.total_predictions ?? 0) > 0);

  const churnPieData = Array.isArray(churnDist?.data)
    ? churnDist.data
    : churnDist
      ? [
          { name: 'Churned', value: churnDist.churned ?? 0, color: CHART_COLORS.churned },
          { name: 'Retained', value: churnDist.retained ?? 0, color: CHART_COLORS.retained },
        ]
      : [];

  const riskPieData = Array.isArray(riskDist?.data)
    ? riskDist.data
    : riskDist
      ? [
          { name: 'High Risk', value: riskDist.high ?? 0, color: CHART_COLORS.churned },
          { name: 'Medium Risk', value: riskDist.medium ?? 0, color: CHART_COLORS.medium },
          { name: 'Low Risk', value: riskDist.low ?? 0, color: CHART_COLORS.retained },
        ]
      : [];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      <div className="page-header">
        <div>
          <h2 className="page-header-title">Executive Churn Overview</h2>
          <p className="page-header-subtitle">
            Historical demonstration metrics and model-predicted churn risk across telecom accounts
          </p>
        </div>
        <div className="page-header-actions">
          <WorkspaceSelector />
          <button
            type="button"
            className="btn btn-secondary"
            onClick={loadDashboard}
            disabled={loading}
          >
            <RefreshCw size={15} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {error && (
        <ErrorBanner
          title="Dashboard data unavailable"
          message={error}
          onRetry={loadDashboard}
          variant="warning"
        />
      )}

      {loading ? (
        <LoadingState message="Loading dashboard KPIs and churn distributions..." />
      ) : !hasRecords ? (
        <Card
          title="Get Started with ChurnIQ"
          subtitle="Fresh account onboarding — no customer records or predictions recorded yet"
        >
          <EmptyState
            title="No batch uploaded yet"
            description="Upload a CSV in Bulk Analysis to see live dashboard metrics, or switch to the IBM Telco Demo Dataset."
            action={
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, justifyContent: 'center' }}>
                <Link to="/bulk-analysis" className="btn btn-primary">
                  Upload Bulk CSV
                </Link>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setWorkspaceSelection('demo', null)}
                >
                  Load Demo Dataset
                </button>
              </div>
            }
          />
        </Card>
      ) : null}

      {hasRecords && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center' }}>
          <StatusBadge variant="neutral">n = {formatNumber(summary.sample_size || summary.total_customers)} customers</StatusBadge>
          {summary.source === 'all' && summary.total_batches > 0 && (
            <StatusBadge variant="primary">
              {summary.total_batches} batch{summary.total_batches === 1 ? '' : 'es'} ({formatNumber(summary.raw_total_count)} raw rows deduplicated)
            </StatusBadge>
          )}
          <StatusBadge variant={summary.has_actual_labels ? 'info' : 'warning'}>
            {summary.has_actual_labels ? 'Actual Historical Labels Present' : 'Predicted Outcomes (Unlabeled Batch)'}
          </StatusBadge>
          {summary.is_small_sample && (
            <StatusBadge variant="warning">Small sample (n &lt; 100) — interpret rates cautiously</StatusBadge>
          )}
        </div>
      )}

      {hasRecords && summary.is_small_sample && (
        <div className="notice-banner warning" style={{ fontSize: '0.84rem' }}>
          <span>
            <strong>Small-sample warning:</strong> This cohort has only {summary.total_customers} records (n &lt; 100). Percentages may swing sharply compared to the 7,043-row training baseline.
          </span>
        </div>
      )}

      <div className="kpi-grid">
        <StatCard
          label="Total Customers"
          value={summary ? formatNumber(summary.total_customers) : '—'}
          meta="Stored customer profiles in workspace"
          icon={Users}
        />
        <StatCard
          label="Predicted High-Risk"
          value={summary ? formatNumber(summary.predicted_high_risk ?? summary.high_risk_customers) : '—'}
          meta="Model output (probability ≥ 0.70)"
          icon={ShieldAlert}
          badge={<StatusBadge variant="danger">High</StatusBadge>}
        />
        <StatCard
          label="Predicted Medium-Risk"
          value={summary ? formatNumber(summary.predicted_medium_risk ?? summary.medium_risk_customers) : '—'}
          meta="Model output (0.40 – 0.69)"
          icon={AlertTriangle}
          badge={<StatusBadge variant="warning">Medium</StatusBadge>}
        />
        <StatCard
          label="Predicted Low-Risk"
          value={summary ? formatNumber(summary.predicted_low_risk ?? summary.low_risk_customers) : '—'}
          meta="Model output (probability < 0.40)"
          icon={CheckCircle2}
          badge={<StatusBadge variant="success">Low</StatusBadge>}
        />
        <StatCard
          label={summary?.has_actual_labels ? 'Actual Historical Churn Rate' : 'Predicted Churn Rate'}
          value={
            summary
              ? formatPercent(
                  summary.has_actual_labels
                    ? summary.historical_churn_rate
                    : summary.predicted_churn_rate
                )
              : '—'
          }
          meta={
            summary?.has_actual_labels
              ? 'Calculated from actual Churn labels in dataset'
              : 'Calculated from ML predictions (unlabeled batch)'
          }
          icon={Percent}
        />
        <StatCard
          label="Total Predictions Performed"
          value={summary ? formatNumber(summary.total_predictions_performed ?? summary.total_predictions) : '—'}
          meta="Individual + bulk scoring runs"
          icon={Activity}
        />
      </div>

      <div className="grid-2">
        <Card
          title={summary?.has_actual_labels ? 'A. Historical Churn Outcomes' : 'A. Predicted Churn Outcomes'}
          subtitle={
            summary?.has_actual_labels
              ? 'Actual Retained vs Churned labels (separate from model risk tiers)'
              : 'Binary ML prediction (Retained vs Churn) — not ground-truth labels'
          }
        >
          <DonutDistributionChart data={churnPieData} />
        </Card>

        <Card
          title="B. Predicted Customer Risk Distribution"
          subtitle="Model-predicted probability risk tiers (High, Medium, Low)"
        >
          <DonutDistributionChart data={riskPieData} />
        </Card>

        <Card
          title="C. Monthly Charges Analysis"
          subtitle="Average monthly charges across churned vs retained customers"
        >
          <BarMetricChart
            data={summary?.monthly_charges_comparison || []}
            xKey="group"
            bars={[
              { dataKey: 'avg_monthly_charges', name: 'Avg Monthly Charges ($)', color: CHART_COLORS.primary },
            ]}
          />
          <p style={{ margin: '10px 0 0', fontSize: '0.78rem', color: 'var(--color-text-secondary)' }}>
            <strong>Retention Play:</strong> Offer tiered loyalty credits or service bundles to high-bill accounts flagged High Risk.
          </p>
        </Card>

        <Card
          title="D. Contract Type Analysis"
          subtitle="Churn distribution across Month-to-month, One-year, and Two-year plans"
        >
          <BarMetricChart
            data={summary?.contract_analysis || []}
            xKey="contract"
            bars={[
              { dataKey: 'churned', name: 'Churned', color: CHART_COLORS.churned },
              { dataKey: 'retained', name: 'Retained', color: CHART_COLORS.retained },
            ]}
          />
          <p style={{ margin: '10px 0 0', fontSize: '0.78rem', color: 'var(--color-text-secondary)' }}>
            <strong>Retention Play:</strong> Incentivize Month-to-month subscribers to upgrade to 1- or 2-year plans with discounted renewal rates.
          </p>
        </Card>

        <Card
          title="E. Customer Tenure Analysis"
          subtitle="Customer tenure cohorts against churn patterns"
        >
          <BarMetricChart
            data={summary?.tenure_analysis || []}
            xKey="tenure_group"
            bars={[
              { dataKey: 'churn_rate', name: 'Churn Rate (%)', color: CHART_COLORS.primary },
            ]}
            yUnit="%"
          />
          <p style={{ margin: '10px 0 0', fontSize: '0.78rem', color: 'var(--color-text-secondary)' }}>
            <strong>Retention Play:</strong> Trigger proactive onboarding check-ins and setup assistance for 0–12 month subscribers.
          </p>
        </Card>

        <Card
          title="F. Payment Method Analysis"
          subtitle="Comparison of churn patterns across billing payment methods"
        >
          <BarMetricChart
            data={summary?.payment_method_analysis || []}
            xKey="payment_method"
            horizontal
            bars={[
              { dataKey: 'churned', name: 'Churned', color: CHART_COLORS.churned },
              { dataKey: 'retained', name: 'Retained', color: CHART_COLORS.retained },
            ]}
          />
          <p style={{ margin: '10px 0 0', fontSize: '0.78rem', color: 'var(--color-text-secondary)' }}>
            <strong>Retention Play:</strong> Offer an auto-pay bill credit to move Electronic check payers onto Bank transfer or Credit card.
          </p>
        </Card>
      </div>
    </div>
  );
}
