import { useCallback, useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import Card from '../components/common/Card';
import ErrorBanner from '../components/common/ErrorBanner';
import LoadingState from '../components/common/LoadingState';
import StatusBadge from '../components/common/StatusBadge';
import BarMetricChart from '../components/charts/BarMetricChart';
import EmptyState from '../components/common/EmptyState';
import WorkspaceSelector from '../components/common/WorkspaceSelector';
import { useWorkspace } from '../context/WorkspaceContext';
import { extractApiError } from '../services/api';
import { getChurnAnalytics, getCustomerSegments } from '../services/analyticsService';
import { CHART_COLORS } from '../utils/constants';
import { formatPercent } from '../utils/formatters';

function deriveInsightCards(analytics) {
  if (!analytics) return [];
  const cards = [];
  const {
    churn_by_contract,
    churn_by_tenure_group,
    churn_by_payment_method,
    churn_by_internet_service,
  } = analytics;

  if (churn_by_contract?.length) {
    const mtm = churn_by_contract.find((r) => r.contract === 'Month-to-month');
    const two = churn_by_contract.find((r) => r.contract === 'Two year');
    if (mtm && two && mtm.churn_rate > two.churn_rate) {
      cards.push({
        title: 'Contract Commitment Gap',
        metric: `${formatPercent(mtm.churn_rate)} vs ${formatPercent(two.churn_rate)}`,
        sampleSize: (mtm.count ?? 0) + (two.count ?? 0),
        observation: `Month-to-month subscribers churn more than two-year subscribers (correlation, not causation).`,
        play: 'Offer a renewal discount or fee waiver to convert Month-to-month accounts into 1- or 2-year plans.',
      });
    }
  }

  if (churn_by_payment_method?.length >= 2) {
    const sorted = [...churn_by_payment_method].sort((a, b) => b.churn_rate - a.churn_rate);
    const high = sorted[0];
    const low = sorted[sorted.length - 1];
    cards.push({
      title: 'Payment Channel Risk',
      metric: `${high.payment_method}: ${formatPercent(high.churn_rate)}`,
      sampleSize: high.count ?? 0,
      observation: `Highest observed churn vs "${low.payment_method}" (${formatPercent(low.churn_rate)}).`,
      play: 'Incentivize switching to automatic bank transfer or credit card with a small monthly bill credit.',
    });
  }

  if (churn_by_tenure_group?.length) {
    const early = churn_by_tenure_group.find((r) => r.tenure_group === '0–12 months');
    const late = churn_by_tenure_group.find((r) => r.tenure_group === '49–72 months');
    if (early && late && early.churn_rate > late.churn_rate) {
      cards.push({
        title: 'Early-Tenure Drop-Off',
        metric: `0–12 mo: ${formatPercent(early.churn_rate)}`,
        sampleSize: early.count ?? 0,
        observation: `Higher observed churn than 49–72 month customers (${formatPercent(late.churn_rate)}).`,
        play: 'Schedule proactive onboarding check-ins and troubleshooting during the first 90 days.',
      });
    }
  }

  if (churn_by_internet_service?.length) {
    const fiber = churn_by_internet_service.find((r) => r.internet_service === 'Fiber optic');
    const dsl = churn_by_internet_service.find((r) => r.internet_service === 'DSL');
    if (fiber && dsl && fiber.churn_rate > dsl.churn_rate) {
      cards.push({
        title: 'Fiber Optic Retention Opportunity',
        metric: `Fiber: ${formatPercent(fiber.churn_rate)}`,
        sampleSize: fiber.count ?? 0,
        observation: `Observed churn exceeds DSL (${formatPercent(dsl.churn_rate)}).`,
        play: 'Review pricing competitiveness and bundle TechSupport or OnlineSecurity promos for fiber users.',
      });
    }
  }

  return cards;
}

export default function Analytics() {
  const navigate = useNavigate();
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

  useEffect(() => {
    loadData();
  }, [loadData]);

  const insightCards = deriveInsightCards(analytics);
  const noData = !analytics || analytics.source === 'empty' || !(analytics.churn_by_contract?.length > 0);

  function handleContractClick(row) {
    if (row?.contract) {
      navigate(`/customers?contract=${encodeURIComponent(row.contract)}`);
    }
  }

  function handleSegmentClick(row) {
    if (segmentFilter === 'contract' && row?.label) {
      navigate(`/customers?contract=${encodeURIComponent(row.label)}`);
    } else {
      navigate('/customers');
    }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      <div className="page-header">
        <div>
          <h2 className="page-header-title">Churn Analytics</h2>
          <p className="page-header-subtitle">
            Aggregated churn patterns across contract type, tenure, payment method, and internet service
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
        <LoadingState message="Loading churn analytics from active workspace..." />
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
          {insightCards.length > 0 && (
            <Card
              title="Structured Business Insights"
              subtitle="Correlations paired with sample sizes (n) and actionable retention plays — not causal claims"
            >
              <div className="grid-2">
                {insightCards.map((card) => (
                  <div
                    key={card.title}
                    style={{
                      border: '1px solid var(--color-border)',
                      borderRadius: 'var(--radius-md)',
                      padding: 14,
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 6,
                      backgroundColor: 'var(--color-surface-muted)',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                      <strong style={{ fontSize: '0.88rem', color: 'var(--color-text-primary)' }}>{card.title}</strong>
                      <StatusBadge variant={card.sampleSize < 15 ? 'warning' : 'neutral'}>
                        n = {card.sampleSize.toLocaleString()}
                      </StatusBadge>
                    </div>
                    <div style={{ fontSize: '0.95rem', fontWeight: 700, color: 'var(--color-primary)' }}>
                      {card.metric}
                    </div>
                    <div style={{ fontSize: '0.8rem', color: 'var(--color-text-secondary)' }}>
                      {card.observation}
                    </div>
                    <div style={{ fontSize: '0.8rem', color: 'var(--color-text-primary)', marginTop: 2 }}>
                      <strong>Play:</strong> {card.play}
                    </div>
                  </div>
                ))}
              </div>
            </Card>
          )}

          <div className="grid-2">
            <Card
              title="Churn Rate by Contract Type"
              subtitle="Click any bar to inspect matching customers in /customers"
            >
              <BarMetricChart
                data={analytics?.churn_by_contract || []}
                xKey="contract"
                horizontal
                yAxisWidth={125}
                bars={[{ dataKey: 'churn_rate', name: 'Churn Rate (%)', color: CHART_COLORS.churned }]}
                yUnit="%"
                onBarClick={handleContractClick}
              />
            </Card>

            <Card
              title="Churn Rate by Tenure Group"
              subtitle="Observed churn across customer tenure cohorts (months)"
            >
              <BarMetricChart
                data={analytics?.churn_by_tenure_group || []}
                xKey="tenure_group"
                horizontal
                yAxisWidth={115}
                bars={[{ dataKey: 'churn_rate', name: 'Churn Rate (%)', color: CHART_COLORS.secondary }]}
                yUnit="%"
              />
            </Card>

            <Card
              title="Churn Rate by Payment Method"
              subtitle="Horizontal layout prevents label clipping across payment channels"
            >
              <BarMetricChart
                data={analytics?.churn_by_payment_method || []}
                xKey="payment_method"
                horizontal
                yAxisWidth={185}
                bars={[{ dataKey: 'churn_rate', name: 'Churn Rate (%)', color: CHART_COLORS.medium }]}
                yUnit="%"
                onBarClick={() => navigate('/customers')}
              />
            </Card>

            <Card
              title="Churn Rate by Internet Service"
              subtitle="Churn distribution across DSL, Fiber optic, and No internet"
            >
              <BarMetricChart
                data={analytics?.churn_by_internet_service || []}
                xKey="internet_service"
                horizontal
                yAxisWidth={110}
                bars={[{ dataKey: 'churn_rate', name: 'Churn Rate (%)', color: CHART_COLORS.primary }]}
                yUnit="%"
                onBarClick={() => navigate('/customers')}
              />
            </Card>

            <Card
              title="Churn Rate by Monthly Charge Range"
              subtitle="Churn distribution across billing amount brackets"
            >
              <BarMetricChart
                data={analytics?.churn_by_charge_range || []}
                xKey="charge_range"
                horizontal
                yAxisWidth={90}
                bars={[{ dataKey: 'churn_rate', name: 'Churn Rate (%)', color: CHART_COLORS.churned }]}
                yUnit="%"
              />
            </Card>

            <Card
              title={`Customer Segmentation — by ${segmentFilter.replace('_', ' ')}`}
              subtitle="Total and churned customer counts per segment group"
            >
              <BarMetricChart
                data={segments?.groups || []}
                xKey="label"
                horizontal
                yAxisWidth={180}
                bars={[
                  { dataKey: 'total', name: 'Total Customers', color: CHART_COLORS.primary },
                  { dataKey: 'churned', name: 'Churned', color: CHART_COLORS.churned },
                ]}
                onBarClick={handleSegmentClick}
              />
            </Card>
          </div>
        </>
      )}
    </div>
  );
}
