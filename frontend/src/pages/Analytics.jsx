import { useCallback, useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import Card from '../components/common/Card';
import ErrorBanner from '../components/common/ErrorBanner';
import LoadingState from '../components/common/LoadingState';
import BarMetricChart from '../components/charts/BarMetricChart';
import EmptyState from '../components/common/EmptyState';
import WorkspaceSelector from '../components/common/WorkspaceSelector';
import { useWorkspace } from '../context/WorkspaceContext';
import { extractApiError } from '../services/api';
import { getChurnAnalytics, getCustomerSegments } from '../services/analyticsService';
import { CHART_COLORS } from '../utils/constants';
import { formatPercent } from '../utils/formatters';

// Rule-based insight generator — derives text from real aggregated numbers, never fabricated.
function deriveInsights(analytics) {
  if (!analytics) return [];
  const insights = [];

  const { churn_by_contract, churn_by_tenure_group, churn_by_payment_method, churn_by_internet_service } = analytics;

  if (churn_by_contract) {
    const mtm = churn_by_contract.find((r) => r.contract === 'Month-to-month');
    const two = churn_by_contract.find((r) => r.contract === 'Two year');
    if (mtm && two && mtm.churn_rate > two.churn_rate) {
      insights.push(
        `Month-to-month customers have a higher historical churn rate (${formatPercent(mtm.churn_rate)}) than customers on two-year contracts (${formatPercent(two.churn_rate)}). Long-term contract commitments are associated with improved retention.`
      );
    }
  }

  if (churn_by_payment_method) {
    const sorted = [...churn_by_payment_method].sort((a, b) => b.churn_rate - a.churn_rate);
    if (sorted.length >= 2) {
      insights.push(
        `The payment method with the highest observed churn rate is "${sorted[0].payment_method}" (${formatPercent(sorted[0].churn_rate)}), compared to "${sorted[sorted.length - 1].payment_method}" (${formatPercent(sorted[sorted.length - 1].churn_rate)}). This is a correlation, not a proven causal factor.`
      );
    }
  }

  if (churn_by_tenure_group) {
    const early = churn_by_tenure_group.find((r) => r.tenure_group === '0–12 months');
    const late = churn_by_tenure_group.find((r) => r.tenure_group === '49–72 months');
    if (early && late && early.churn_rate > late.churn_rate) {
      insights.push(
        `Customers in the first year of service (0–12 months) show a higher churn rate (${formatPercent(early.churn_rate)}) than long-tenured customers (49–72 months: ${formatPercent(late.churn_rate)}). Early retention efforts may have the highest impact.`
      );
    }
  }

  if (churn_by_internet_service) {
    const fiber = churn_by_internet_service.find((r) => r.internet_service === 'Fiber optic');
    const dsl = churn_by_internet_service.find((r) => r.internet_service === 'DSL');
    if (fiber && dsl && fiber.churn_rate > dsl.churn_rate) {
      insights.push(
        `Fiber optic subscribers have a higher observed churn rate (${formatPercent(fiber.churn_rate)}) than DSL subscribers (${formatPercent(dsl.churn_rate)}). This may reflect higher expectations or competitive alternatives in the fiber market.`
      );
    }
  }

  return insights;
}

export default function Analytics() {
  const { queryParams, setWorkspaceSelection } = useWorkspace();
  const [segmentFilter, setSegmentFilter] = useState('contract');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [analytics, setAnalytics] = useState(null);
  const [segments, setSegments] = useState(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [analyticsRes, segmentsRes] = await Promise.all([
        getChurnAnalytics(queryParams),
        getCustomerSegments({ ...queryParams, group_by: segmentFilter }),
      ]);
      setAnalytics(analyticsRes);
      setSegments(segmentsRes);
    } catch (err) {
      setAnalytics(null);
      setSegments(null);
      setError(extractApiError(err, 'Unable to load analytics data.'));
    } finally {
      setLoading(false);
    }
  }, [queryParams, segmentFilter]);

  useEffect(() => { loadData(); }, [loadData]);

  const insights = deriveInsights(analytics);

  const noData = !analytics || analytics.source === 'empty' || !(analytics.churn_by_contract?.length > 0);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      <div className="page-header">
        <div>
          <h2 className="page-header-title">Churn Analytics</h2>
          <p className="page-header-subtitle">
            Aggregated historical churn patterns across contract type, tenure, payment method and internet service
          </p>
        </div>
        <div className="page-header-actions">
          <WorkspaceSelector />
          <select
            className="form-select"
            style={{ width: 170 }}
            value={segmentFilter}
            onChange={(e) => setSegmentFilter(e.target.value)}
          >
            <option value="contract">By Contract</option>
            <option value="tenure">By Tenure Group</option>
            <option value="internet_service">By Internet Service</option>
            <option value="payment_method">By Payment Method</option>
          </select>
          <button type="button" className="btn btn-secondary" onClick={loadData} disabled={loading}>
            <RefreshCw size={15} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {error && (
        <ErrorBanner
          title="Analytics unavailable"
          message={error}
          onRetry={loadData}
          variant="warning"
        />
      )}

      {loading ? (
        <LoadingState message="Loading churn analytics from historical dataset..." />
      ) : noData ? (
        <Card>
          <EmptyState
            title="No batch uploaded yet"
            description="Upload a CSV in Bulk Analysis to compute live churn analytics, or switch to the IBM Telco Demo Dataset."
            action={
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setWorkspaceSelection('demo', null)}
              >
                Load Demo Dataset
              </button>
            }
          />
        </Card>
      ) : (
        <>
          {/* Business Insights Panel */}
          {insights.length > 0 && (
            <Card
              title="Automated Business Insights"
              subtitle="Rule-based observations derived strictly from actual aggregated historical statistics — correlations, not causal claims"
            >
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {insights.map((insight, idx) => (
                  <div key={idx} className="notice-banner info" style={{ alignItems: 'flex-start' }}>
                    <span style={{ fontSize: '0.875rem', lineHeight: 1.6 }}>{insight}</span>
                  </div>
                ))}
              </div>
            </Card>
          )}

          <div className="grid-2">
            <Card
              title="Churn Rate by Contract Type"
              subtitle="Percentage of churned customers in each contract category"
            >
              <BarMetricChart
                data={analytics?.churn_by_contract || []}
                xKey="contract"
                bars={[{ dataKey: 'churn_rate', name: 'Churn Rate (%)', color: CHART_COLORS.churned }]}
                yUnit="%"
              />
            </Card>

            <Card
              title="Churn Rate by Tenure Group"
              subtitle="Churn across customer tenure cohorts (months)"
            >
              <BarMetricChart
                data={analytics?.churn_by_tenure_group || []}
                xKey="tenure_group"
                bars={[{ dataKey: 'churn_rate', name: 'Churn Rate (%)', color: CHART_COLORS.secondary }]}
                yUnit="%"
              />
            </Card>

            <Card
              title="Churn Rate by Payment Method"
              subtitle="Observed churn rates across billing payment channels"
            >
              <BarMetricChart
                data={analytics?.churn_by_payment_method || []}
                xKey="payment_method"
                bars={[{ dataKey: 'churn_rate', name: 'Churn Rate (%)', color: CHART_COLORS.medium }]}
                yUnit="%"
              />
            </Card>

            <Card
              title="Churn Rate by Internet Service"
              subtitle="Churn distribution across DSL, Fiber optic and No internet"
            >
              <BarMetricChart
                data={analytics?.churn_by_internet_service || []}
                xKey="internet_service"
                bars={[{ dataKey: 'churn_rate', name: 'Churn Rate (%)', color: CHART_COLORS.primary }]}
                yUnit="%"
              />
            </Card>

            <Card
              title="Churn Rate by Monthly Charge Range"
              subtitle="Churn distribution across billing amount brackets"
            >
              <BarMetricChart
                data={analytics?.churn_by_charge_range || []}
                xKey="charge_range"
                bars={[{ dataKey: 'churn_rate', name: 'Churn Rate (%)', color: CHART_COLORS.churned }]}
                yUnit="%"
              />
            </Card>

            <Card
              title={`Customer Segmentation — by ${segmentFilter.replace('_', ' ')}`}
              subtitle="Total customer count per segment group"
            >
              <BarMetricChart
                data={segments?.groups || []}
                xKey="label"
                bars={[
                  { dataKey: 'total', name: 'Total Customers', color: CHART_COLORS.primary },
                  { dataKey: 'churned', name: 'Churned', color: CHART_COLORS.churned },
                ]}
              />
            </Card>
          </div>
        </>
      )}
    </div>
  );
}
