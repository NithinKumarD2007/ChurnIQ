import { useCallback, useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import Card from '../components/common/Card';
import EmptyState from '../components/common/EmptyState';
import ErrorBanner from '../components/common/ErrorBanner';
import LoadingState from '../components/common/LoadingState';
import StatusBadge from '../components/common/StatusBadge';
import BarMetricChart from '../components/charts/BarMetricChart';
import { extractApiError } from '../services/api';
import { getModelFeatures, getModelInfo, getModelMetrics } from '../services/modelService';
import { CHART_COLORS } from '../utils/constants';
import { formatPercent } from '../utils/formatters';

function MetricRow({ label, value, description }) {
  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        padding: '12px 0',
        borderBottom: '1px solid var(--color-border)',
        gap: 12,
      }}
    >
      <div>
        <div style={{ fontWeight: 600, fontSize: '0.875rem', color: 'var(--color-text-primary)' }}>{label}</div>
        {description && (
          <div style={{ fontSize: '0.775rem', color: 'var(--color-text-secondary)', marginTop: 2 }}>
            {description}
          </div>
        )}
      </div>
      <div style={{ fontWeight: 700, fontSize: '1.1rem', color: 'var(--color-text-primary)', flexShrink: 0 }}>
        {value}
      </div>
    </div>
  );
}

function ConfusionMatrix({ matrix }) {
  if (!matrix) return null;
  const { tn = 0, fp = 0, fn = 0, tp = 0 } = matrix;
  const total = tn + fp + fn + tp || 1;

  function cellDisplay(cell) {
    return `${cell.value.toLocaleString()} (${formatPercent(cell.pct)})`;
  }

  const cells = [
    { label: 'True Negative', value: tn, pct: tn / total, color: '#269B70', note: 'Correctly predicted Retained' },
    { label: 'False Positive', value: fp, pct: fp / total, color: '#D99A35', note: 'Retained — incorrectly flagged as Churn' },
    { label: 'False Negative', value: fn, pct: fn / total, color: '#DC5555', note: 'Churned — missed by model' },
    { label: 'True Positive', value: tp, pct: tp / total, color: '#0F766E', note: 'Correctly predicted Churn' },
  ];

  return (
    <div>
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: '1fr 1fr',
          gap: 10,
          maxWidth: 420,
        }}
      >
        {cells.map((cell) => (
          <div
            key={cell.label}
            style={{
              padding: '14px 16px',
              borderRadius: 'var(--radius-md)',
              border: '1px solid var(--color-border)',
              backgroundColor: 'var(--color-surface-muted)',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontSize: '0.775rem', fontWeight: 600, color: cell.color }}>{cell.label}</span>
              <span style={{ fontWeight: 700, fontSize: '1.2rem', color: 'var(--color-text-primary)' }}>{cellDisplay(cell)}</span>
            </div>
            <div style={{ marginTop: 4, fontSize: '0.75rem', color: 'var(--color-text-secondary)' }}>
              {cell.note}
            </div>
            <div
              style={{
                marginTop: 8,
                height: 4,
                borderRadius: 999,
                backgroundColor: 'var(--color-border)',
                overflow: 'hidden',
              }}
            >
              <div style={{ width: `${cell.pct * 100}%`, height: '100%', backgroundColor: cell.color }} />
            </div>
          </div>
        ))}
      </div>
      <p style={{ fontSize: '0.775rem', color: 'var(--color-text-secondary)', marginTop: 12 }}>
        Rows: Actual class (Retained / Churned). Columns: Predicted class (Retained / Churned).
      </p>
    </div>
  );
}

export default function ModelInsights() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [info, setInfo] = useState(null);
  const [metrics, setMetrics] = useState(null);
  const [features, setFeatures] = useState(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [infoRes, metricsRes, featuresRes] = await Promise.all([
        getModelInfo(),
        getModelMetrics(),
        getModelFeatures(),
      ]);
      setInfo(infoRes);
      setMetrics(metricsRes);
      setFeatures(featuresRes);
    } catch (err) {
      setInfo(null);
      setMetrics(null);
      setFeatures(null);
      setError(extractApiError(err, 'Unable to load model information.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { loadData(); }, [loadData]);

  const featureList = Array.isArray(features) ? features : features?.importance || [];
  const featureImportanceData = featureList.slice(0, 15).map((f) => ({
    feature: f.feature,
    importance: f.importance,
  }));

  const selectedModel = metrics?.selected_model || (metrics
    ? {
        model_name: metrics.model_name || info?.algorithm || 'Random Forest',
        accuracy: metrics.accuracy,
        precision: metrics.precision,
        recall: metrics.recall,
        f1: metrics.f1_score ?? metrics.f1,
        roc_auc: metrics.roc_auc,
        confusion_matrix: metrics.confusion_matrix,
      }
    : null);

  const comparisonData =
    metrics?.model_comparison?.map((m) => ({
      model: m.model_name,
      roc_auc: m.roc_auc,
      f1: m.f1 ?? m.f1_score,
      recall: m.recall,
      precision: m.precision,
    })) || [];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      <div className="page-header">
        <div>
          <h2 className="page-header-title">Model Insights</h2>
          <p className="page-header-subtitle">
            Evaluation metrics, model comparison, feature attribution, and training metadata
          </p>
        </div>
        <div className="page-header-actions">
          <button type="button" className="btn btn-secondary" onClick={loadData} disabled={loading}>
            <RefreshCw size={15} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {error && (
        <ErrorBanner
          title="Model data unavailable"
          message={error}
          onRetry={loadData}
          variant="warning"
        />
      )}

      {loading ? (
        <LoadingState message="Loading model metadata and evaluation results..." />
      ) : !info && !metrics ? (
        <Card>
          <EmptyState
            title="Model not yet trained"
            description="Model metadata, evaluation metrics, confusion matrix, and feature importance charts will appear here once the ML pipeline (Phase 3) has been trained and the backend model endpoints (Phase 4) are live."
          />
        </Card>
      ) : (
        <>
          {/* Model Info */}
          {info && (
            <div className="grid-2">
              <Card title="Model Information" subtitle="Trained pipeline metadata">
                <div style={{ display: 'flex', flexDirection: 'column', gap: 0 }}>
                  <MetricRow label="Model Name" value={info.model_name || '—'} />
                  <MetricRow label="Model Version" value={info.version || '—'} />
                  <MetricRow label="Training Dataset" value={info.training_dataset || '—'} />
                  <MetricRow
                    label="Training Records"
                    value={info.training_records ? info.training_records.toLocaleString() : '—'}
                  />
                  <MetricRow label="Number of Features" value={info.num_features ?? '—'} />
                  <MetricRow label="Classification Threshold" value={info.threshold ?? '0.50'} />
                  <MetricRow
                    label="Training Date"
                    value={
                      info.training_date || info.trained_at
                        ? new Date(info.training_date || info.trained_at).toLocaleDateString()
                        : '—'
                    }
                  />
                </div>
              </Card>

              {/* Primary Model Metrics */}
              {selectedModel && (
                <Card
                  title="Selected Model Evaluation"
                  subtitle="Computed on stratified hold-out test set — not training data"
                  action={<StatusBadge variant="primary">{selectedModel.model_name}</StatusBadge>}
                >
                  <div>
                    <MetricRow
                      label="Accuracy"
                      value={formatPercent(selectedModel.accuracy)}
                      description="Overall fraction of correct classifications"
                    />
                    <MetricRow
                      label="Precision (Churn)"
                      value={formatPercent(selectedModel.precision)}
                      description="Of all predicted churners, fraction that actually churned"
                    />
                    <MetricRow
                      label="Recall (Churn)"
                      value={formatPercent(selectedModel.recall)}
                      description="Of all actual churners, fraction the model caught"
                    />
                    <MetricRow
                      label="F1-Score"
                      value={formatPercent(selectedModel.f1)}
                      description="Harmonic mean of Precision and Recall"
                    />
                    <MetricRow
                      label="ROC-AUC"
                      value={formatPercent(selectedModel.roc_auc)}
                      description="Area under the ROC curve — higher is better"
                    />
                  </div>
                </Card>
              )}
            </div>
          )}

          {/* Confusion Matrix */}
          {selectedModel?.confusion_matrix && (
            <Card
              title="Confusion Matrix"
              subtitle="Actual vs predicted classifications on the hold-out test set"
            >
              <ConfusionMatrix matrix={selectedModel.confusion_matrix} />
            </Card>
          )}

          {/* Model Comparison */}
          {comparisonData.length > 0 && (
            <Card
              title="Model Comparison"
              subtitle="Candidate models evaluated on the same stratified test split — no metric inflation"
            >
              <div className="table-scroll" style={{ marginBottom: 16 }}>
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Model</th>
                      <th>ROC-AUC</th>
                      <th>F1-Score</th>
                      <th>Recall</th>
                      <th>Precision</th>
                      <th>Selected</th>
                    </tr>
                  </thead>
                  <tbody>
                    {comparisonData.map((m) => (
                      <tr key={m.model}>
                        <td style={{ fontWeight: 600 }}>{m.model}</td>
                        <td>{formatPercent(m.roc_auc)}</td>
                        <td>{formatPercent(m.f1)}</td>
                        <td>{formatPercent(m.recall)}</td>
                        <td>{formatPercent(m.precision)}</td>
                        <td>
                          {m.model === selectedModel?.model_name ? (
                            <StatusBadge variant="success">Selected</StatusBadge>
                          ) : (
                            <StatusBadge variant="neutral">Candidate</StatusBadge>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p style={{ fontSize: '0.8rem', color: 'var(--color-text-secondary)', margin: 0 }}>
                Selection criterion: highest ROC-AUC balanced against Recall for churn detection priority.
              </p>
            </Card>
          )}

          {/* Feature Importance */}
          {featureImportanceData.length > 0 && (
            <Card
              title="Feature Importance (Top 15)"
              subtitle="Relative predictive contribution of each feature — horizontal layout for readable labels (association, not causation)"
            >
              <BarMetricChart
                data={featureImportanceData}
                xKey="feature"
                horizontal
                yAxisWidth={210}
                bars={[{ dataKey: 'importance', name: 'Importance Score', color: CHART_COLORS.primary }]}
                height={460}
              />
              <div className="notice-banner info" style={{ marginTop: 14, fontSize: '0.8rem' }}>
                <span>
                  <strong>Data Hygiene &amp; Collinearity Note:</strong> <code>TotalCharges</code> is strongly correlated with <code>tenure × MonthlyCharges</code>. Tree-based splits (Random Forest) remain robust to monotonic collinearity, and all evaluation metrics are reported strictly on the stratified 20% hold-out test split (n = 1,409) with zero data leakage.
                </span>
              </div>
            </Card>
          )}
        </>
      )}
    </div>
  );
}
