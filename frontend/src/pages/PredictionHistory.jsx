import { useCallback, useEffect, useState } from 'react';
import { Download, Eye, FileSpreadsheet, History, Search, X } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import Card from '../components/common/Card';
import EmptyState from '../components/common/EmptyState';
import ErrorBanner from '../components/common/ErrorBanner';
import StatusBadge from '../components/common/StatusBadge';
import DataTable from '../components/tables/DataTable';
import { extractApiError } from '../services/api';
import {
  getBulkUploadResults,
  getPredictionDetail,
  listBulkUploads,
  listPredictionHistory,
} from '../services/predictionService';
import { exportRecordsToCsv } from '../utils/csvUtils';
import { formatCurrency, formatDateTime, formatPercent, getRiskVariant } from '../utils/formatters';

const PAGE_SIZE = 20;
const RUN_PAGE_SIZE = 25;

export default function PredictionHistory() {
  const navigate = useNavigate();

  // Individual & row-level audit log state
  const [search, setSearch] = useState('');
  const [riskFilter, setRiskFilter] = useState('all');
  const [sourceFilter, setSourceFilter] = useState('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [page, setPage] = useState(1);

  const [allRows, setAllRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Stored CSV batch runs state
  const [csvRuns, setCsvRuns] = useState([]);
  const [runsLoading, setRunsLoading] = useState(true);
  const [activeRun, setActiveRun] = useState(null);
  const [runLoading, setRunLoading] = useState(false);
  const [runPage, setRunPage] = useState(1);
  const [runSearch, setRunSearch] = useState('');

  // Row detail panel
  const [selectedId, setSelectedId] = useState(null);
  const [detail, setDetail] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);

  const fetchHistory = useCallback(async () => {
    setLoading(true);
    setRunsLoading(true);
    setError('');
    try {
      const [predRes, runsRes] = await Promise.all([
        listPredictionHistory(), // No 50-record cap
        listBulkUploads(),
      ]);
      setAllRows(Array.isArray(predRes) ? predRes : predRes?.items || []);
      setCsvRuns(Array.isArray(runsRes) ? runsRes : []);
    } catch (err) {
      setAllRows([]);
      setCsvRuns([]);
      setError(extractApiError(err, 'Unable to load prediction history.'));
    } finally {
      setLoading(false);
      setRunsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchHistory();
  }, [fetchHistory]);

  async function handleInspectRun(run) {
    setRunLoading(true);
    setRunPage(1);
    setRunSearch('');
    try {
      const fullRun = await getBulkUploadResults(run.id);
      setActiveRun(fullRun);
    } catch (err) {
      setError(extractApiError(err, 'Unable to load CSV run records.'));
    } finally {
      setRunLoading(false);
    }
  }

  async function handleRowClick(row) {
    setSelectedId(row.id);
    setDetailLoading(true);
    setDetail(null);
    try {
      const d = await getPredictionDetail(row.id);
      setDetail(d);
    } catch {
      setDetail(row);
    } finally {
      setDetailLoading(false);
    }
  }

  // Client-side filter + pagination over full audit log
  const filteredRows = allRows.filter((row) => {
    const cid = String(row.customer_id || '').toLowerCase();
    const matchSearch = !search.trim() || cid.includes(search.trim().toLowerCase());
    const risk = String(row.risk_category || row.risk_level || '');
    const matchRisk = riskFilter === 'all' || risk.toLowerCase() === riskFilter.toLowerCase();
    const src = String(row.prediction_source || row.prediction_type || '').toLowerCase();
    const matchSource =
      sourceFilter === 'all' ||
      (sourceFilter === 'individual' ? src === 'single' || src === 'individual' : src === sourceFilter);
    const created = row.created_at ? String(row.created_at).slice(0, 10) : '';
    const matchFrom = !dateFrom || (created && created >= dateFrom);
    const matchTo = !dateTo || (created && created <= dateTo);
    return matchSearch && matchRisk && matchSource && matchFrom && matchTo;
  });
  const pagedRows = filteredRows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  // Filter + paginate inspected CSV run rows
  const runRows = (activeRun?.results || []).filter((r) => {
    const cid = String(r.customerID || r.customer_id || '').toLowerCase();
    return !runSearch.trim() || cid.includes(runSearch.trim().toLowerCase());
  });
  const pagedRunRows = runRows.slice((runPage - 1) * RUN_PAGE_SIZE, runPage * RUN_PAGE_SIZE);

  const runColumns = [
    { key: 'file_name', label: 'CSV File Name', render: (r) => r.file_name || 'upload.csv' },
    { key: 'created_at', label: 'Analyzed At', render: (r) => formatDateTime(r.created_at) },
    { key: 'total_records', label: 'Rows', render: (r) => (r.total_records ?? 0).toLocaleString() },
    { key: 'high_risk_count', label: 'High Risk', render: (r) => <StatusBadge variant="danger">{r.high_risk_count ?? 0}</StatusBadge> },
    { key: 'medium_risk_count', label: 'Medium Risk', render: (r) => <StatusBadge variant="warning">{r.medium_risk_count ?? 0}</StatusBadge> },
    { key: 'low_risk_count', label: 'Low Risk', render: (r) => <StatusBadge variant="success">{r.low_risk_count ?? 0}</StatusBadge> },
    { key: 'average_churn_probability', label: 'Avg Prob.', render: (r) => formatPercent(r.average_churn_probability) },
    {
      key: 'actions',
      label: 'Inspect',
      render: (r) => (
        <button type="button" className="btn btn-secondary btn-sm" onClick={() => handleInspectRun(r)}>
          <Eye size={14} />
          <span>View All Rows</span>
        </button>
      ),
    },
  ];

  const inspectedRowColumns = [
    { key: 'customerID', label: 'Customer ID', render: (r) => r.customerID || r.customer_id || '—' },
    { key: 'tenure', label: 'Tenure', render: (r) => `${r.tenure ?? 0} mo` },
    { key: 'Contract', label: 'Contract', render: (r) => r.Contract || '—' },
    { key: 'MonthlyCharges', label: 'Monthly Charges', render: (r) => formatCurrency(r.MonthlyCharges) },
    { key: 'churn_probability', label: 'Probability', render: (r) => formatPercent(r.churn_probability) },
    {
      key: 'risk_level',
      label: 'Risk',
      render: (r) => (
        <StatusBadge variant={getRiskVariant(r.risk_level || r.risk_category)}>
          {r.risk_level || r.risk_category || '—'}
        </StatusBadge>
      ),
    },
  ];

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
          onClick={(e) => {
            e.stopPropagation();
            if (row.customer_id) navigate(`/customers/${encodeURIComponent(row.customer_id)}`);
          }}
        >
          {row.customer_id || '—'}
        </button>
      ),
    },
    { key: 'created_at', label: 'Scored At', render: (row) => formatDateTime(row.created_at) },
    { key: 'churn_probability', label: 'Probability', render: (row) => formatPercent(row.churn_probability) },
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
            Full audit log of stored CSV batch runs and individual churn predictions (no 50-record cap)
          </p>
        </div>
        <div className="page-header-actions">
          <button
            type="button"
            className="btn btn-secondary"
            disabled={filteredRows.length === 0}
            onClick={() => exportRecordsToCsv(filteredRows, `churniq_history_${Date.now()}.csv`)}
          >
            <Download size={15} />
            <span>Export Audit CSV ({filteredRows.length})</span>
          </button>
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

      {/* Stored CSV Runs */}
      <Card
        title="Analyzed CSV Runs"
        subtitle={`${csvRuns.length} saved batch upload${csvRuns.length === 1 ? '' : 's'} — click View All Rows to inspect every processed record`}
      >
        <DataTable
          columns={runColumns}
          rows={csvRuns}
          rowKey={(r) => r.id}
          loading={runsLoading}
          emptyTitle="No CSV runs stored yet"
          emptyDescription="Upload a CSV in Bulk Analysis to store it here as a full inspectable run."
        />
      </Card>

      {/* Full Run Inspection Panel */}
      {(activeRun || runLoading) && (
        <Card
          title={activeRun ? `Run Inspection: ${activeRun.file_name}` : 'Loading CSV Run...'}
          subtitle={activeRun ? `${(activeRun.results || []).length.toLocaleString()} stored records` : ''}
          action={
            activeRun && (
              <div style={{ display: 'flex', gap: 8 }}>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  disabled={runRows.length === 0}
                  onClick={() => exportRecordsToCsv(runRows, `run_${activeRun.file_name || 'export.csv'}`)}
                >
                  <Download size={14} />
                  <span>Export CSV ({runRows.length})</span>
                </button>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => setActiveRun(null)}>
                  <X size={15} />
                </button>
              </div>
            )
          }
        >
          <div className="table-toolbar">
            <div style={{ position: 'relative' }}>
              <Search size={15} style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--color-text-muted)' }} />
              <input
                type="search"
                className="form-input"
                style={{ paddingLeft: 32, width: 220 }}
                placeholder="Search customer ID in run..."
                value={runSearch}
                onChange={(e) => { setRunSearch(e.target.value); setRunPage(1); }}
              />
            </div>
          </div>
          <DataTable
            columns={inspectedRowColumns}
            rows={pagedRunRows}
            rowKey={(r, idx) => r.customerID || r.customer_id || idx}
            loading={runLoading}
            page={runPage}
            pageSize={RUN_PAGE_SIZE}
            totalItems={runRows.length}
            onPageChange={setRunPage}
            emptyTitle="No rows found in this run"
            emptyDescription="Try clearing the search filter."
          />
        </Card>
      )}

      {/* Full Individual + Row-Level Audit Log */}
      <div style={{ display: 'flex', flexDirection: selectedId ? 'row' : 'column', gap: 20, alignItems: 'flex-start' }}>
        <Card title="All Prediction Records" subtitle={`Showing ${filteredRows.length.toLocaleString()} total record(s)`} style={{ flex: 1, minWidth: 0 }}>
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
            rows={pagedRows}
            rowKey={(row) => row.id}
            loading={loading}
            emptyTitle="No prediction records found"
            emptyDescription="Run an individual prediction or upload a CSV in Bulk Analysis to log records here."
            page={page}
            pageSize={PAGE_SIZE}
            totalItems={filteredRows.length}
            onPageChange={setPage}
            onRowClick={handleRowClick}
          />
        </Card>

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
                    ['Risk Category', detail.risk_category || detail.risk_level],
                    ['Source', detail.prediction_source || detail.prediction_type],
                    ['Model Version', detail.model_version],
                    ['Scored At', formatDateTime(detail.created_at)],
                  ].map(([label, value]) => (
                    <div key={label} className="kv-item">
                      <span className="kv-label">{label}</span>
                      <span className="kv-value">{value || '—'}</span>
                    </div>
                  ))}
                  {(detail.risk_category || detail.risk_level) && (
                    <StatusBadge variant={getRiskVariant(detail.risk_category || detail.risk_level)} style={{ alignSelf: 'flex-start' }}>
                      {detail.risk_category || detail.risk_level} Risk
                    </StatusBadge>
                  )}
                </div>
              ) : (
                <EmptyState icon={History} title="No detail available" description="Click a prediction row to view its details." />
              )}
            </Card>
          </div>
        )}
      </div>
    </div>
  );
}
