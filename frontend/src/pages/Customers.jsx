import { useCallback, useEffect, useState } from 'react';
import { Eye, Search } from 'lucide-react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import Card from '../components/common/Card';
import ErrorBanner from '../components/common/ErrorBanner';
import StatusBadge from '../components/common/StatusBadge';
import WorkspaceSelector from '../components/common/WorkspaceSelector';
import DataTable from '../components/tables/DataTable';
import { useWorkspace } from '../context/WorkspaceContext';
import { extractApiError } from '../services/api';
import { listCustomers } from '../services/customerService';
import { formatCurrency, getRiskVariant } from '../utils/formatters';

export default function Customers() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { queryParams } = useWorkspace();

  const [search, setSearch] = useState(searchParams.get('search') || '');
  const [churnStatus, setChurnStatus] = useState('all');
  const [contractType, setContractType] = useState(searchParams.get('contract') || 'all');
  const [riskCategory, setRiskCategory] = useState('all');
  const [sortBy, setSortBy] = useState('tenure');
  const [sortOrder, setSortOrder] = useState('desc');
  const [page, setPage] = useState(1);
  const pageSize = 10;

  const [rows, setRows] = useState([]);
  const [totalItems, setTotalItems] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const querySearch = searchParams.get('search') || '';
    if (querySearch !== search) {
      setSearch(querySearch);
      setPage(1);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  const fetchCustomers = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await listCustomers({
        ...queryParams,
        search: search.trim() || undefined,
        churn_status: churnStatus !== 'all' ? churnStatus : undefined,
        contract: contractType !== 'all' ? contractType : undefined,
        risk_category: riskCategory !== 'all' ? riskCategory : undefined,
        sort_by: sortBy,
        sort_order: sortOrder,
        page,
        page_size: pageSize,
      });
      setRows(response.items || []);
      setTotalItems(response.total ?? 0);
    } catch (err) {
      setRows([]);
      setTotalItems(0);
      setError(extractApiError(err, 'Unable to load customer records.'));
    } finally {
      setLoading(false);
    }
  }, [queryParams, search, churnStatus, contractType, riskCategory, sortBy, sortOrder, page]);

  useEffect(() => {
    fetchCustomers();
  }, [fetchCustomers]);

  function handleSort(columnKey) {
    if (sortBy === columnKey) {
      setSortOrder((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortBy(columnKey);
      setSortOrder('asc');
    }
    setPage(1);
  }

  function handleSearchChange(value) {
    setSearch(value);
    setPage(1);
    if (value.trim()) {
      setSearchParams({ search: value.trim() });
    } else {
      setSearchParams({});
    }
  }

  const columns = [
    {
      key: 'customerID',
      label: 'Customer ID',
      render: (row) => row.customer_id || row.customerID || '—',
    },
    { key: 'gender', label: 'Gender' },
    {
      key: 'SeniorCitizen',
      label: 'Senior Citizen',
      render: (row) => {
        const val = row.senior_citizen ?? row.SeniorCitizen;
        return val === true || val === 1 || String(val).toLowerCase() === 'yes' ? 'Yes' : 'No';
      },
    },
    {
      key: 'tenure',
      label: 'Tenure',
      sortable: true,
      render: (row) => `${row.tenure ?? 0} mo`,
    },
    {
      key: 'Contract',
      label: 'Contract Type',
      render: (row) => row.contract || row.Contract || '—',
    },
    {
      key: 'monthly_charges',
      label: 'Monthly Charges',
      sortable: true,
      render: (row) => formatCurrency(row.monthly_charges ?? row.MonthlyCharges),
    },
    {
      key: 'total_charges',
      label: 'Total Charges',
      render: (row) => formatCurrency(row.total_charges ?? row.TotalCharges),
    },
    {
      key: 'InternetService',
      label: 'Internet Service',
      render: (row) => row.internet_service || row.InternetService || '—',
    },
    {
      key: 'Churn',
      label: 'Churn Status',
      render: (row) => {
        const label = row.historical_churn_label ?? row.Churn;
        if (label === null || label === undefined) {
          return <StatusBadge variant="neutral">Unlabeled</StatusBadge>;
        }
        const churned =
          label === true || String(label).toLowerCase() === 'yes';
        return (
          <StatusBadge variant={churned ? 'danger' : 'success'}>
            {churned ? 'Churned' : 'Retained'}
          </StatusBadge>
        );
      },
    },
    {
      key: 'risk_level',
      label: 'Predicted Risk',
      render: (row) => {
        const risk = row.predicted_risk || row.risk_level;
        return risk ? (
          <StatusBadge variant={getRiskVariant(risk)}>
            {risk}
          </StatusBadge>
        ) : (
          <StatusBadge variant="neutral">Not Scored</StatusBadge>
        );
      },
    },
    {
      key: 'actions',
      label: 'Details',
      render: (row) => {
        const id = row.customer_id || row.customerID;
        return (
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={(e) => {
              e.stopPropagation();
              navigate(`/customers/${encodeURIComponent(id)}`);
            }}
          >
            <Eye size={14} />
            <span>View</span>
          </button>
        );
      },
    },
  ];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      <div className="page-header">
        <div>
          <h2 className="page-header-title">Customer Directory</h2>
          <p className="page-header-subtitle">
            Search, filter, and inspect telecom customer attributes and predicted churn risk
          </p>
        </div>
        <div className="page-header-actions">
          <WorkspaceSelector />
        </div>
      </div>

      {error && (
        <ErrorBanner
          title="Customer directory unavailable"
          message={error}
          onRetry={fetchCustomers}
          variant="warning"
        />
      )}

      <Card>
        <div className="table-toolbar">
          <div className="table-filters">
            <div style={{ position: 'relative' }}>
              <Search
                size={15}
                style={{
                  position: 'absolute',
                  left: 10,
                  top: '50%',
                  transform: 'translateY(-50%)',
                  color: 'var(--color-text-muted)',
                }}
              />
              <input
                type="search"
                className="form-input"
                style={{ paddingLeft: 32, width: 220 }}
                placeholder="Search customer ID..."
                aria-label="Search by customer ID"
                value={search}
                onChange={(e) => handleSearchChange(e.target.value)}
              />
            </div>

            <select
              className="form-select"
              style={{ width: 155 }}
              aria-label="Filter by churn status"
              value={churnStatus}
              onChange={(e) => {
                setChurnStatus(e.target.value);
                setPage(1);
              }}
            >
              <option value="all">All Churn Status</option>
              <option value="churned">Churned</option>
              <option value="retained">Retained</option>
              <option value="unlabeled">Unlabeled</option>
            </select>

            <select
              className="form-select"
              style={{ width: 165 }}
              aria-label="Filter by contract type"
              value={contractType}
              onChange={(e) => {
                setContractType(e.target.value);
                setPage(1);
              }}
            >
              <option value="all">All Contracts</option>
              <option value="Month-to-month">Month-to-month</option>
              <option value="One year">One year</option>
              <option value="Two year">Two year</option>
            </select>

            <select
              className="form-select"
              style={{ width: 155 }}
              aria-label="Filter by predicted risk"
              value={riskCategory}
              onChange={(e) => {
                setRiskCategory(e.target.value);
                setPage(1);
              }}
            >
              <option value="all">All Risk Tiers</option>
              <option value="High">High Risk</option>
              <option value="Medium">Medium Risk</option>
              <option value="Low">Low Risk</option>
            </select>
          </div>
        </div>

        <DataTable
          columns={columns}
          rows={rows}
          loading={loading}
          emptyTitle="No customer records found"
          emptyDescription="No matching customer records exist in your workspace yet, or the backend customer endpoint is awaiting Phase 4/5 integration."
          sortBy={sortBy}
          sortOrder={sortOrder}
          onSort={handleSort}
          page={page}
          pageSize={pageSize}
          totalItems={totalItems}
          onPageChange={setPage}
          onRowClick={(row) => navigate(`/customers/${encodeURIComponent(row.customer_id)}`)}
        />
      </Card>
    </div>
  );
}
