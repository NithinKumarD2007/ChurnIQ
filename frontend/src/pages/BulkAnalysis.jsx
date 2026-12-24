import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Info,
  Search,
  Upload,
  X,
} from 'lucide-react';
import Card from '../components/common/Card';
import EmptyState from '../components/common/EmptyState';
import ErrorBanner from '../components/common/ErrorBanner';
import LoadingState from '../components/common/LoadingState';
import StatCard from '../components/common/StatCard';
import StatusBadge from '../components/common/StatusBadge';
import DataTable from '../components/tables/DataTable';
import { extractApiError } from '../services/api';
import { predictBulkCsv } from '../services/predictionService';
import { useWorkspace } from '../context/WorkspaceContext';
import { buildSampleCsvContent, exportRecordsToCsv, parseAndValidateCsv } from '../utils/csvUtils';
import { formatCurrency, formatPercent, getRiskVariant } from '../utils/formatters';

const MAX_MB = 10;
const PAGE_SIZE = 15;

export default function BulkAnalysis() {
  const fileInputRef = useRef(null);
  const [dragging, setDragging] = useState(false);
  const {
    bulkResults: results,
    setBulkResults: setResults,
    registerBulkUploadResult,
    restoreLatestBatch,
  } = useWorkspace();

  // Upload state
  const [file, setFile] = useState(null);
  const [validation, setValidation] = useState(null); // { valid, headers, missingColumns, previewRows, totalRows, rowErrors }
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState('');

  // Results filter state
  const [search, setSearch] = useState('');
  const [riskFilter, setRiskFilter] = useState('all');
  const [sortBy, setSortBy] = useState('churn_probability');
  const [sortOrder, setSortOrder] = useState('desc');
  const [page, setPage] = useState(1);

  useEffect(() => {
    if (!results) {
      restoreLatestBatch();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function handleFileSelect(selectedFile) {
    if (!selectedFile) return;
    if (!selectedFile.name.toLowerCase().endsWith('.csv')) {
      setUploadError('Only CSV files are supported. Please upload a .csv file.');
      return;
    }
    if (selectedFile.size > MAX_MB * 1024 * 1024) {
      setUploadError(`File size exceeds the ${MAX_MB} MB limit. Please reduce the file size.`);
      return;
    }
    setUploadError('');
    setResults(null);
    setSearch('');
    setRiskFilter('all');
    setPage(1);
    setFile(selectedFile);

    const reader = new FileReader();
    reader.onload = (evt) => {
      const parsed = parseAndValidateCsv(evt.target.result, 10);
      setValidation(parsed);
    };
    reader.readAsText(selectedFile);
  }

  function handleDrop(e) {
    e.preventDefault();
    setDragging(false);
    const dropped = e.dataTransfer.files[0];
    if (dropped) handleFileSelect(dropped);
  }

  function handleReset() {
    setFile(null);
    setValidation(null);
    setResults(null);
    setUploadError('');
    setSearch('');
    setRiskFilter('all');
    setPage(1);
    if (fileInputRef.current) fileInputRef.current.value = '';
  }

  async function handleSubmitUpload() {
    if (!file || !validation?.valid) return;
    setUploading(true);
    setUploadError('');
    try {
      const response = await predictBulkCsv(file);
      await registerBulkUploadResult(response);
      setPage(1);
    } catch (err) {
      setUploadError(extractApiError(err, 'Bulk prediction failed.'));
    } finally {
      setUploading(false);
    }
  }

  function downloadSample() {
    const content = buildSampleCsvContent();
    const blob = new Blob([content], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'churniq_sample_customers.csv';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }

  // Filtered + sorted results for display
  const allRows = results?.results || results?.rows || [];
  const filteredRows = allRows
    .filter((row) => {
      const matchSearch =
        !search.trim() ||
        String(row.customer_id || row.customerID || '').toLowerCase().includes(search.toLowerCase());
      const riskVal = row.risk_category || row.risk_level || '';
      const matchRisk =
        riskFilter === 'all' || riskVal.toLowerCase() === riskFilter.toLowerCase();
      return matchSearch && matchRisk;
    })
    .sort((a, b) => {
      const aVal = a[sortBy] ?? 0;
      const bVal = b[sortBy] ?? 0;
      if (sortOrder === 'asc') return aVal > bVal ? 1 : -1;
      return aVal < bVal ? 1 : -1;
    });

  const pagedRows = filteredRows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  function handleSort(key) {
    if (sortBy === key) {
      setSortOrder((p) => (p === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortBy(key);
      setSortOrder('desc');
    }
    setPage(1);
  }

  const resultColumns = [
    {
      key: 'customer_id',
      label: 'Customer ID',
      render: (row) => row.customer_id || row.customerID || '—',
    },
    {
      key: 'tenure',
      label: 'Tenure',
      sortable: true,
      render: (row) => `${row.tenure ?? '—'} mo`,
    },
    {
      key: 'Contract',
      label: 'Contract',
      render: (row) => row.contract || row.Contract || '—',
    },
    {
      key: 'MonthlyCharges',
      label: 'Monthly Charges',
      sortable: true,
      render: (row) => formatCurrency(row.monthly_charges ?? row.MonthlyCharges),
    },
    {
      key: 'churn_probability',
      label: 'Churn Probability',
      sortable: true,
      render: (row) => {
        const risk = (row.risk_category || row.risk_level || '').toLowerCase();
        return (
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <div className="prob-bar-track" style={{ width: 60, flexShrink: 0 }}>
              <div
                className="prob-bar-fill"
                style={{
                  width: `${Math.min(100, (row.churn_probability ?? 0) * 100)}%`,
                  backgroundColor:
                    risk === 'high' ? '#DC5555' : risk === 'medium' ? '#D99A35' : '#269B70',
                }}
              />
            </div>
            <span>{formatPercent(row.churn_probability)}</span>
          </div>
        );
      },
    },
    {
      key: 'risk_level',
      label: 'Risk',
      render: (row) => {
        const risk = row.risk_category || row.risk_level;
        return risk ? <StatusBadge variant={getRiskVariant(risk)}>{risk}</StatusBadge> : '—';
      },
    },
  ];

  const previewColumns =
    validation?.headers?.slice(0, 8).map((h) => ({ key: h, label: h })) || [];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      <div className="page-header">
        <div>
          <h2 className="page-header-title">Bulk CSV Churn Analysis</h2>
          <p className="page-header-subtitle">
            Upload a CSV of telecom subscribers to batch-score churn probability across your entire customer base
          </p>
        </div>
        <div className="page-header-actions">
          <button type="button" className="btn btn-secondary" onClick={downloadSample}>
            <Download size={15} />
            <span>Download Sample CSV</span>
          </button>
          {(file || results) && (
            <button type="button" className="btn btn-ghost" onClick={handleReset}>
              <X size={15} />
              <span>Reset</span>
            </button>
          )}
        </div>
      </div>

      <div className="notice-banner info">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <Info size={16} style={{ flexShrink: 0, color: 'var(--color-primary)' }} />
          <span>
            <strong>Supported format:</strong> CSV with the IBM Telco Customer Churn column schema (20 required columns).
            Max file size: {MAX_MB} MB. Download the sample CSV to see the exact column layout.
          </span>
        </div>
      </div>

      {uploadError && (
        <ErrorBanner
          title="Upload error"
          message={uploadError}
          onRetry={file ? handleSubmitUpload : undefined}
        />
      )}

      {/* Upload dropzone */}
      {!results && (
        <Card title="1. Upload Customer CSV">
          <div
            className={`dropzone ${dragging ? 'dragging' : ''}`}
            onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
            onDragLeave={() => setDragging(false)}
            onDrop={handleDrop}
            onClick={() => fileInputRef.current?.click()}
            role="button"
            tabIndex={0}
            aria-label="Drop a CSV file here or click to browse"
            onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') fileInputRef.current?.click(); }}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".csv"
              style={{ display: 'none' }}
              onChange={(e) => handleFileSelect(e.target.files[0])}
            />
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10 }}>
              <div className="state-box-icon" style={{ width: 48, height: 48 }}>
                <FileSpreadsheet size={22} />
              </div>
              {file ? (
                <div style={{ textAlign: 'center' }}>
                  <div style={{ fontWeight: 600, color: 'var(--color-text-primary)' }}>{file.name}</div>
                  <div style={{ fontSize: '0.8rem', color: 'var(--color-text-secondary)', marginTop: 4 }}>
                    {(file.size / 1024).toFixed(1)} KB — click or drop to replace
                  </div>
                </div>
              ) : (
                <>
                  <div style={{ fontWeight: 600, color: 'var(--color-text-primary)' }}>
                    Drag and drop your CSV file here
                  </div>
                  <div style={{ fontSize: '0.825rem', color: 'var(--color-text-secondary)' }}>
                    or click to browse files — .csv only, max {MAX_MB} MB
                  </div>
                </>
              )}
            </div>
          </div>
        </Card>
      )}

      {/* Validation results */}
      {validation && !results && (
        <Card
          title="2. File Validation"
          subtitle={`${validation.totalRows} customer record${validation.totalRows !== 1 ? 's' : ''} detected`}
          action={
            <StatusBadge variant={validation.valid ? 'success' : 'danger'}>
              {validation.valid ? 'Valid' : 'Validation Failed'}
            </StatusBadge>
          }
        >
          {validation.missingColumns.length > 0 && (
            <div className="notice-banner error" style={{ marginBottom: 14 }}>
              <div>
                <strong>Missing required columns ({validation.missingColumns.length}):</strong>
                <div style={{ marginTop: 6, display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                  {validation.missingColumns.map((col) => (
                    <span key={col} className="badge badge-danger">{col}</span>
                  ))}
                </div>
              </div>
            </div>
          )}

          {validation.rowErrors.length > 0 && (
            <div className="notice-banner warning" style={{ marginBottom: 14 }}>
              <div>
                <strong>{validation.rowErrors.length} row validation issue{validation.rowErrors.length !== 1 ? 's' : ''}:</strong>
                <ul style={{ margin: '8px 0 0', paddingLeft: 18, fontSize: '0.825rem' }}>
                  {validation.rowErrors.slice(0, 8).map((err, i) => (
                    <li key={i}>{err}</li>
                  ))}
                  {validation.rowErrors.length > 8 && (
                    <li>…and {validation.rowErrors.length - 8} more</li>
                  )}
                </ul>
              </div>
            </div>
          )}

          {validation.valid && validation.previewRows.length > 0 && (
            <div style={{ marginBottom: 16 }}>
              <div className="card-subtitle" style={{ marginBottom: 10 }}>Preview (first 10 rows):</div>
              <DataTable
                columns={previewColumns}
                rows={validation.previewRows}
                rowKey={(row, idx) => idx}
                emptyTitle="No preview rows"
              />
            </div>
          )}

          <div style={{ display: 'flex', gap: 10 }}>
            <button
              type="button"
              className="btn btn-primary"
              disabled={!validation.valid || uploading}
              onClick={handleSubmitUpload}
            >
              <Upload size={15} />
              <span>{uploading ? 'Scoring customers...' : `Score ${validation.totalRows} Customer${validation.totalRows !== 1 ? 's' : ''}`}</span>
            </button>
            <button type="button" className="btn btn-secondary" onClick={handleReset}>
              <X size={15} />
              <span>Cancel</span>
            </button>
          </div>
        </Card>
      )}

      {uploading && <LoadingState message="Running batch churn prediction — please wait..." />}

      {/* Results */}
      {results && (
        <>
          <div className="kpi-grid" style={{ gridTemplateColumns: 'repeat(5, minmax(0,1fr))' }}>
            <StatCard
              label="Records Processed"
              value={results.total_records ?? results.summary?.total_records ?? allRows.length}
              meta="Successfully scored"
              icon={CheckCircle2}
            />
            <StatCard
              label="High Risk"
              value={results.high_risk_count ?? results.summary?.high_risk ?? allRows.filter((r) => (r.risk_category || r.risk_level) === 'High').length}
              meta="Probability ≥ 0.70"
              badge={<StatusBadge variant="danger">High</StatusBadge>}
            />
            <StatCard
              label="Medium Risk"
              value={results.medium_risk_count ?? results.summary?.medium_risk ?? allRows.filter((r) => (r.risk_category || r.risk_level) === 'Medium').length}
              meta="Probability 0.40–0.69"
              badge={<StatusBadge variant="warning">Medium</StatusBadge>}
            />
            <StatCard
              label="Low Risk"
              value={results.low_risk_count ?? results.summary?.low_risk ?? allRows.filter((r) => (r.risk_category || r.risk_level) === 'Low').length}
              meta="Probability < 0.40"
              badge={<StatusBadge variant="success">Low</StatusBadge>}
            />
            <StatCard
              label="Avg Churn Probability"
              value={formatPercent(results.average_churn_probability ?? results.summary?.avg_churn_probability ?? (allRows.reduce((s, r) => s + (r.churn_probability ?? 0), 0) / (allRows.length || 1)))}
              meta="Across all scored records"
            />
          </div>

          {results.summary?.rejected_records > 0 && (
            <div className="notice-banner warning">
              <AlertTriangle size={16} style={{ flexShrink: 0 }} />
              <span>
                <strong>{results.summary.rejected_records} records were rejected</strong> during preprocessing due to missing or invalid values and were excluded from scoring.
              </span>
            </div>
          )}

          <Card title="Scored Customer Results">
            <div className="table-toolbar">
              <div className="table-filters">
                <div style={{ position: 'relative' }}>
                  <Search size={15} style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--color-text-muted)' }} />
                  <input
                    type="search"
                    className="form-input"
                    style={{ paddingLeft: 32, width: 220 }}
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
              </div>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => exportRecordsToCsv(filteredRows, `churniq_bulk_${Date.now()}.csv`)}
                disabled={filteredRows.length === 0}
              >
                <Download size={15} />
                <span>Export CSV ({filteredRows.length})</span>
              </button>
            </div>

            <DataTable
              columns={resultColumns}
              rows={pagedRows}
              rowKey={(row, idx) => row.customer_id || row.customerID || idx}
              emptyTitle="No results match your filters"
              emptyDescription="Adjust the search term or risk filter to show scored customers."
              sortBy={sortBy}
              sortOrder={sortOrder}
              onSort={handleSort}
              page={page}
              pageSize={PAGE_SIZE}
              totalItems={filteredRows.length}
              onPageChange={setPage}
            />
          </Card>
        </>
      )}

      {/* Pre-upload empty state */}
      {!file && !results && (
        <Card>
          <EmptyState
            icon={FileSpreadsheet}
            title="No file uploaded yet"
            description="Upload a CSV with the required 20 Telco column schema to batch-score your customers. Use the sample CSV to see the expected format."
            action={
              <button type="button" className="btn btn-secondary" onClick={downloadSample}>
                <Download size={15} />
                <span>Download Sample CSV</span>
              </button>
            }
          />
        </Card>
      )}
    </div>
  );
}
