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
import { extractApiError } from '../services/api';
import {
  getChurnDistribution,
  getDashboardSummary,
  getRiskDistribution,
} from '../services/dashboardService';
import { CHART_COLORS } from '../utils/constants';
import { formatNumber, formatPercent } from '../utils/formatters';

export default function Dashboard() {
  const [dateRange, setDateRange] = useState('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [summary, setSummary] = useState(null);
  const [churnDist, setChurnDist] = useState(null);
  const [riskDist, setRiskDist] = useState(null);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = dateRange === 'all' ? {} : { date_range: dateRange };
      const [summaryRes, churnRes, riskRes] = await Promise.all([
        getDashboardSummary(params),
        getChurnDistribution(params),
        getRiskDistribution(params),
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
  }, [dateRange]);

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
          <select
            className="form-select"
            style={{ width: 170 }}
            aria-label="Filter dashboard date range"
            value={dateRange}
            onChange={(e) => setDateRange(e.target.value)}
          >
            <option value="all">All Records</option>
            <option value="30d">Last 30 Days</option>
            <option value="90d">Last 90 Days</option>
            <option value="365d">Last 12 Months</option>
          </select>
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
            title="No dashboard metrics to display yet"
            description="All KPIs and charts are computed strictly from real database records and ML prediction outputs. Once the backend API and historical dataset / predictions are active, live analytics will appear here."
            action={
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, justifyContent: 'center' }}>
                <Link to="/predict" className="btn btn-primary">
                  Run Individual Prediction
                </Link>
                <Link to="/bulk-analysis" className="btn btn-secondary">
                  Upload Bulk CSV
                </Link>
              </div>
            }
          />
        </Card>
      ) : null}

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
          label="Actual Historical Churn Rate"
          value={summary ? formatPercent(summary.historical_churn_rate) : '—'}
          meta="Calculated strictly from records with known historical labels"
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
          title="A. Historical Churn Distribution"
          subtitle="Known historical outcomes (Churned vs Retained)"
        >
          <DonutDistributionChart data={churnPieData} />
        </Card>

        <Card
          title="B. Predicted Customer Risk Distribution"
          subtitle="Model-predicted risk tiers (High, Medium, Low)"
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
        </Card>

        <Card
          title="E. Customer Tenure Analysis"
          subtitle="Customer tenure cohorts against historical churn patterns"
        >
          <BarMetricChart
            data={summary?.tenure_analysis || []}
            xKey="tenure_group"
            bars={[
              { dataKey: 'churn_rate', name: 'Churn Rate (%)', color: CHART_COLORS.primary },
            ]}
            yUnit="%"
          />
        </Card>

        <Card
          title="F. Payment Method Analysis"
          subtitle="Comparison of churn patterns across billing payment methods"
        >
          <BarMetricChart
            data={summary?.payment_method_analysis || []}
            xKey="payment_method"
            bars={[
              { dataKey: 'churned', name: 'Churned', color: CHART_COLORS.churned },
              { dataKey: 'retained', name: 'Retained', color: CHART_COLORS.retained },
            ]}
          />
        </Card>
      </div>
    </div>
  );
}
