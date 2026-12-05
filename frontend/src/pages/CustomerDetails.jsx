import { useCallback, useEffect, useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import Card from '../components/common/Card';
import EmptyState from '../components/common/EmptyState';
import ErrorBanner from '../components/common/ErrorBanner';
import LoadingState from '../components/common/LoadingState';
import StatusBadge from '../components/common/StatusBadge';
import DataTable from '../components/tables/DataTable';
import { extractApiError } from '../services/api';
import {
  getCustomerDetails,
  getCustomerPredictions,
} from '../services/customerService';
import {
  formatCurrency,
  formatDateTime,
  formatPercent,
  getRiskVariant,
} from '../utils/formatters';

function KeyValueList({ items }) {
  return (
    <div className="kv-grid">
      {items.map(({ label, value }) => (
        <div key={label} className="kv-item">
          <span className="kv-label">{label}</span>
          <span className="kv-value">{value ?? '—'}</span>
        </div>
      ))}
    </div>
  );
}

export default function CustomerDetails() {
  const { customerId } = useParams();
  const [customer, setCustomer] = useState(null);
  const [predictions, setPredictions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadCustomer = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [detailRes, predRes] = await Promise.all([
        getCustomerDetails(customerId),
        getCustomerPredictions(customerId),
      ]);
      const normalized = detailRes?.profile
        ? {
            customer_id: detailRes.customerID || detailRes.profile.customerID,
            gender: detailRes.profile.gender,
            senior_citizen:
              detailRes.profile.SeniorCitizen === 'Yes' || detailRes.profile.SeniorCitizen === true,
            partner: detailRes.profile.Partner,
            dependents: detailRes.profile.Dependents,
            tenure: detailRes.profile.tenure,
            phone_service: detailRes.services?.PhoneService,
            multiple_lines: detailRes.services?.MultipleLines,
            internet_service: detailRes.services?.InternetService,
            online_security: detailRes.services?.OnlineSecurity,
            online_backup: detailRes.services?.OnlineBackup,
            device_protection: detailRes.services?.DeviceProtection,
            tech_support: detailRes.services?.TechSupport,
            streaming_tv: detailRes.services?.StreamingTV,
            streaming_movies: detailRes.services?.StreamingMovies,
            contract: detailRes.billing?.Contract,
            paperless_billing: detailRes.billing?.PaperlessBilling,
            payment_method: detailRes.billing?.PaymentMethod,
            monthly_charges: detailRes.billing?.MonthlyCharges,
            total_charges: detailRes.billing?.TotalCharges,
            historical_churn_label:
              detailRes.profile.Churn === undefined
                ? null
                : detailRes.profile.Churn === 'Yes' || detailRes.profile.Churn === true,
            latest_prediction: detailRes.latest_prediction,
          }
        : detailRes;
      setCustomer(normalized);
      setPredictions(predRes?.items || predRes || []);
    } catch (err) {
      setCustomer(null);
      setPredictions([]);
      setError(extractApiError(err, 'Unable to load customer profile.'));
    } finally {
      setLoading(false);
    }
  }, [customerId]);

  useEffect(() => {
    loadCustomer();
  }, [loadCustomer]);

  const latestPrediction = predictions[0] || customer?.latest_prediction;

  const predictionColumns = [
    { key: 'id', label: 'Prediction ID' },
    {
      key: 'created_at',
      label: 'Prediction Date',
      render: (row) => formatDateTime(row.created_at),
    },
    {
      key: 'churn_probability',
      label: 'Probability',
      render: (row) => formatPercent(row.churn_probability),
    },
    {
      key: 'risk_category',
      label: 'Risk Tier',
      render: (row) => {
        const risk = row.risk_category || row.risk_level;
        return (
          <StatusBadge variant={getRiskVariant(risk)}>
            {risk}
          </StatusBadge>
        );
      },
    },
    {
      key: 'prediction_source',
      label: 'Source',
      render: (row) => row.prediction_source || row.prediction_type || 'single',
    },
    { key: 'model_version', label: 'Model Version' },
  ];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      <div className="page-header">
        <div>
          <Link
            to="/customers"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              fontSize: '0.825rem',
              color: 'var(--color-primary)',
              marginBottom: 6,
            }}
          >
            <ArrowLeft size={14} />
            <span>Back to Customers</span>
          </Link>
          <h2 className="page-header-title">Customer Profile: {customerId}</h2>
          <p className="page-header-subtitle">
            Account attributes, subscription services, billing profile, and prediction history
          </p>
        </div>
      </div>

      {error && (
        <ErrorBanner
          title="Customer record unavailable"
          message={error}
          onRetry={loadCustomer}
          variant="warning"
        />
      )}

      {loading ? (
        <LoadingState message="Loading customer details..." />
      ) : !customer ? (
        <EmptyState
          title="Customer record not found"
          description="This customer profile could not be retrieved from the backend API yet."
        />
      ) : (
        <>
          <div className="grid-2">
            <Card title="Customer Information" subtitle="Demographics and tenure">
              <KeyValueList
                items={[
                  { label: 'Customer ID', value: customer.customer_id },
                  { label: 'Gender', value: customer.gender },
                  { label: 'Senior Citizen', value: customer.senior_citizen ? 'Yes' : 'No' },
                  { label: 'Partner', value: customer.partner },
                  { label: 'Dependents', value: customer.dependents },
                  { label: 'Tenure', value: `${customer.tenure ?? 0} months` },
                ]}
              />
            </Card>

            <Card
              title="Latest Model Risk Assessment"
              subtitle="Statistical probability estimate — not a guarantee of churn"
              action={
                latestPrediction?.risk_category && (
                  <StatusBadge variant={getRiskVariant(latestPrediction.risk_category)}>
                    {latestPrediction.risk_category} Risk
                  </StatusBadge>
                )
              }
            >
              {latestPrediction ? (
                <KeyValueList
                  items={[
                    {
                      label: 'Predicted Churn Probability',
                      value: formatPercent(latestPrediction.churn_probability),
                    },
                    { label: 'Risk Classification', value: latestPrediction.risk_category },
                    { label: 'Model Version', value: latestPrediction.model_version },
                    {
                      label: 'Scored At',
                      value: formatDateTime(latestPrediction.created_at),
                    },
                  ]}
                />
              ) : (
                <EmptyState
                  title="No model predictions yet"
                  description="Run an individual or bulk churn prediction for this customer to view risk estimates."
                />
              )}
            </Card>

            <Card title="Subscription & Services" subtitle="Active telecom & add-on services">
              <KeyValueList
                items={[
                  { label: 'Phone Service', value: customer.phone_service },
                  { label: 'Multiple Lines', value: customer.multiple_lines },
                  { label: 'Internet Service', value: customer.internet_service },
                  { label: 'Online Security', value: customer.online_security },
                  { label: 'Online Backup', value: customer.online_backup },
                  { label: 'Device Protection', value: customer.device_protection },
                  { label: 'Tech Support', value: customer.tech_support },
                  { label: 'Streaming TV', value: customer.streaming_tv },
                  { label: 'Streaming Movies', value: customer.streaming_movies },
                ]}
              />
            </Card>

            <Card title="Billing Information" subtitle="Contract terms and charges">
              <KeyValueList
                items={[
                  { label: 'Contract', value: customer.contract },
                  { label: 'Paperless Billing', value: customer.paperless_billing },
                  { label: 'Payment Method', value: customer.payment_method },
                  {
                    label: 'Monthly Charges',
                    value: formatCurrency(customer.monthly_charges),
                  },
                  { label: 'Total Charges', value: formatCurrency(customer.total_charges) },
                  {
                    label: 'Historical Churn Label',
                    value:
                      customer.historical_churn_label === null ||
                      customer.historical_churn_label === undefined
                        ? 'Unlabeled'
                        : customer.historical_churn_label
                          ? 'Churned'
                          : 'Retained',
                  },
                ]}
              />
            </Card>
          </div>

          <Card
            title="Previous Prediction Results"
            subtitle="Historical risk scoring runs associated with this customer"
          >
            <DataTable
              columns={predictionColumns}
              rows={predictions}
              emptyTitle="No previous predictions"
              emptyDescription="Predictions executed for this customer will appear here."
            />
          </Card>
        </>
      )}
    </div>
  );
}
