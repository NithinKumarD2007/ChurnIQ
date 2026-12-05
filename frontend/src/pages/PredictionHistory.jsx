import { useCallback, useEffect, useState } from 'react';
import { History, Search } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import Card from '../components/common/Card';
import EmptyState from '../components/common/EmptyState';
import ErrorBanner from '../components/common/ErrorBanner';
import StatusBadge from '../components/common/StatusBadge';
import DataTable from '../components/tables/DataTable';
import { extractApiError } from '../services/api';
import { getPredictionDetail, listPredictionHistory } from '../services/predictionService';
import { formatDateTime, formatPercent, getRiskVariant } from '../utils/formatters';

const PAGE_SIZE = 15;

export default function PredictionHistory() {
  const navigate = useNavigate();

  const [search, setSearch] = useState('');
  const [riskFilter, setRiskFilter] = useState('all');
  const [sourceFilter, setSourceFilter] = useState('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [page, setPage] = useState(1);

  const [rows, setRows] = useState([]);
  const [totalItems, setTotalItems] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Detail panel
  const [selectedId, setSelectedId] = useState(null);
  const [detail, setDetail] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);

  const fetchHistory = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await listPredictionHistory({
        search: search.trim() || undefined,
        risk_category: riskFilter !== 'all' ? riskFilter : undefined,
        prediction_source: sourceFilter !== 'all' ? sourceFilter : undefined,
        date_from: dateFrom || undefined,
        date_to: dateTo || undefined,
        page,
        page_size: PAGE_SIZE,
      });
      const items = Array.isArray(response) ? response : (response.items || []);
      setRows(items);
      setTotalItems(Array.isArray(response) ? items.length : (response.total ?? items.length));
    } catch (err) {
      setRows([]);
      setTotalItems(0);
      setError(extractApiError(err, 'Unable to load prediction history.'));
    } finally {
      setLoading(false);
    }
  }, [search, riskFilter, sourceFilter, dateFrom, dateTo, page]);

  useEffect(() => { fetchHistory(); }, [fetchHistory]);

  async function handleRowClick(row) {
    setSelectedId(row.id);
    setDetailLoading(true);
    setDetail(null);
    try {
      const d = await getPredictionDetail(row.id);
      setDetail(d);
    } catch {
      setDetail(row); // fallback to row data
    } finally {
      setDetailLoading(false);
    }
  }

  const columns = [
    { key: 'id', label: 'Prediction ID', render: (row) => <span style={{ fontFamily: 'monospace', fontSize: '0.8rem' }}>{String(row.id).slice(0, 12)}…</span> },
    {
      key: 'customer_id',
      label: 'Customer Ref',
      render: (row) => (
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          style={{ padding: '0 4px', height: 'auto', textDecoration: 'underline', color: 'var(--color-primary)' }}
          onClick={(e) => { e.stopPropagation(); if (row.customer_id) navigate(`/customers/${encodeURIComponent(row.customer_id)}`); }}
        >
          {row.customer_id || '—'}
        </button>
      ),
    },
    {
      key: 'created_at',
      label: 'Scored At',
      render: (row) => formatDateTime(row.created_at),
    },
    {
      key: 'churn_probability',
      label: 'Probability',
      render: (row) => formatPercent(row.churn_probability),
    },
    {
      key: 'risk_category',
      label: 'Risk',
      render: (row) => {
        const risk = row.risk_category || row.risk_level;
        return risk ? <StatusBadge variant={getRiskVariant(risk)}>{risk}</StatusBadge> : '—';
      },
    },
    {
      key: 'prediction_source',
      label: 'Source',
      render: (row) => (
        <StatusBadge variant="neutral">{row.prediction_source || row.prediction_type || 'single'}</StatusBadge>
      ),
    },
    {
      key: 'model_version',
      label: 'Model Version',
      render: (row) => <span style={{ fontFamily: 'monospace', fontSize: '0.8rem' }}>{row.model_version || '—'}</span>,
    },
  ];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      <div className="page-header">
        <div>
          <h2 className="page-header-title">Prediction History</h2>
          <p className="page-header-subtitle">
            Audit log of all individual and bulk churn predictions run in your workspace
          </p>
        </div>
      </div>

      {error && (
        <ErrorBanner
          title="Prediction history unavailable"
          message={error}
          onRetry={fetchHistory}
          variant="warning"
        />
      )}

      <div style={{ display: 'flex', flexDirection: selectedId ? 'row' : 'column', gap: 20, alignItems: 'flex-start' }}>
        <Card style={{ flex: 1, minWidth: 0 }}>
          {/* Filters toolbar */}
          <div className="table-toolbar">
            <div className="table-filters" style={{ flexWrap: 'wrap' }}>
              <div style={{ position: 'relative' }}>
                <Search size={15} style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--color-text-muted)' }} />
                <input
                  type="search"
                  className="form-input"
                  style={{ paddingLeft: 32, width: 200 }}
                  placeholder="Search customer ID..."
                  value={search}
                  onChange={(e) => { setSearch(e.target.value); setPage(1); }}
                />
              </div>
              <select
                className="form-select"
                style={{ width: 150 }}
                value={riskFilter}
                onChange={(e) => { setRiskFilter(e.target.value); setPage(1); }}
              >
                <option value="all">All Risk Tiers</option>
                <option value="High">High Risk</option>
                <option value="Medium">Medium Risk</option>
                <option value="Low">Low Risk</option>
              </select>
              <select
                className="form-select"
                style={{ width: 155 }}
                value={sourceFilter}
                onChange={(e) => { setSourceFilter(e.target.value); setPage(1); }}
              >
                <option value="all">All Sources</option>
                <option value="individual">Individual</option>
                <option value="bulk">Bulk Upload</option>
              </select>
              <input
                type="date"
                className="form-input"
                style={{ width: 145 }}
                aria-label="From date"
                value={dateFrom}
                onChange={(e) => { setDateFrom(e.target.value); setPage(1); }}
              />
              <input
                type="date"
                className="form-input"
                style={{ width: 145 }}
                aria-label="To date"
                value={dateTo}
                onChange={(e) => { setDateTo(e.target.value); setPage(1); }}
              />
            </div>
          </div>

          <DataTable
            columns={columns}
            rows={rows}
            rowKey={(row) => row.id}
            loading={loading}
            emptyTitle="No prediction records found"
            emptyDescription="Individual and bulk predictions will be logged here automatically once the backend /api/predictions endpoint and Supabase persistence are live (Phases 4–5)."
            page={page}
            pageSize={PAGE_SIZE}
            totalItems={totalItems}
            onPageChange={setPage}
            onRowClick={handleRowClick}
          />
        </Card>

        {/* Detail side panel */}
        {selectedId && (
          <div style={{ width: 320, flexShrink: 0 }}>
            <Card
              title="Prediction Detail"
              subtitle={`ID: ${String(selectedId).slice(0, 16)}…`}
              action={
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => setSelectedId(null)}>✕</button>
              }
            >
              {detailLoading ? (
                <div style={{ display: 'flex', justifyContent: 'center', padding: 20 }}>
                  <div className="spinner" />
                </div>
              ) : detail ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  {[
                    ['Customer ID', detail.customer_id],
                    ['Churn Probability', formatPercent(detail.churn_probability)],
                    ['Risk Category', detail.risk_category],
                    ['Source', detail.prediction_source],
                    ['Model Version', detail.model_version],
                    ['Scored At', formatDateTime(detail.created_at)],
                  ].map(([label, value]) => (
                    <div key={label} className="kv-item">
                      <span className="kv-label">{label}</span>
                      <span className="kv-value">{value || '—'}</span>
                    </div>
                  ))}
                  {detail.risk_category && (
                    <StatusBadge variant={getRiskVariant(detail.risk_category)} style={{ alignSelf: 'flex-start' }}>
                      {detail.risk_category} Risk
                    </StatusBadge>
                  )}
                </div>
              ) : (
                <EmptyState title="No detail available" description="Click a prediction row to view its details." />
              )}
            </Card>
          </div>
        )}

        {!selectedId && rows.length === 0 && !loading && !error && (
          <Card style={{ width: '100%' }}>
            <EmptyState
              icon={History}
              title="No predictions recorded yet"
              description="Run an individual prediction or upload a bulk CSV to generate prediction records that persist in this history log."
            />
          </Card>
        )}
      </div>
    </div>
  );
}
