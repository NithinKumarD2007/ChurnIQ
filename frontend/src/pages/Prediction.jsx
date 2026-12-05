import { useState } from 'react';
import { Info, RotateCcw, Sparkles } from 'lucide-react';
import Card from '../components/common/Card';
import EmptyState from '../components/common/EmptyState';
import ErrorBanner from '../components/common/ErrorBanner';
import StatusBadge from '../components/common/StatusBadge';
import FormField from '../components/forms/FormField';
import { extractApiError } from '../services/api';
import { predictSingleCustomer } from '../services/predictionService';
import {
  INITIAL_PREDICTION_FORM,
  RISK_COLORS,
  TELCO_OPTIONS,
} from '../utils/constants';
import { formatPercent, getRiskVariant } from '../utils/formatters';
import { validatePredictionForm } from '../utils/validators';

export default function Prediction() {
  const [form, setForm] = useState(INITIAL_PREDICTION_FORM);
  const [errors, setErrors] = useState({});
  const [loading, setLoading] = useState(false);
  const [apiError, setApiError] = useState('');
  const [result, setResult] = useState(null);

  function updateField(name, value) {
    setForm((prev) => ({ ...prev, [name]: value }));
    if (errors[name]) {
      setErrors((prev) => {
        const next = { ...prev };
        delete next[name];
        return next;
      });
    }
  }

  function handleReset() {
    setForm(INITIAL_PREDICTION_FORM);
    setErrors({});
    setApiError('');
    setResult(null);
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setApiError('');

    const validationErrors = validatePredictionForm(form);
    setErrors(validationErrors);
    if (Object.keys(validationErrors).length > 0) return;

    setLoading(true);
    try {
      const payload = {
        customer_id: form.customerID.trim() || undefined,
        gender: form.gender,
        SeniorCitizen: form.SeniorCitizen ? 'Yes' : 'No',
        Partner: form.Partner,
        Dependents: form.Dependents,
        tenure: Number(form.tenure),
        PhoneService: form.PhoneService,
        MultipleLines: form.MultipleLines,
        InternetService: form.InternetService,
        OnlineSecurity: form.OnlineSecurity,
        OnlineBackup: form.OnlineBackup,
        DeviceProtection: form.DeviceProtection,
        TechSupport: form.TechSupport,
        StreamingTV: form.StreamingTV,
        StreamingMovies: form.StreamingMovies,
        Contract: form.Contract,
        PaperlessBilling: form.PaperlessBilling,
        PaymentMethod: form.PaymentMethod,
        MonthlyCharges: Number(form.MonthlyCharges),
        TotalCharges: Number(form.TotalCharges),
      };
      const prediction = await predictSingleCustomer(payload);
      setResult(prediction);
    } catch (err) {
      setResult(null);
      setApiError(extractApiError(err, 'Unable to compute churn prediction.'));
    } finally {
      setLoading(false);
    }
  }

  const probability = result?.churn_probability ?? 0;
  const riskCategory = result?.risk_level || result?.risk_category;
  const riskColor = RISK_COLORS[riskCategory] || '#0F766E';
  const riskFactors = result?.top_risk_factors || result?.contributing_features || [];
  const retentionActions = result?.retention_recommendations || result?.retention_actions || [];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      <div className="page-header">
        <div>
          <h2 className="page-header-title">Individual Customer Churn Prediction</h2>
          <p className="page-header-subtitle">
            Score a single telecom subscriber using the trained scikit-learn preprocessing and classification pipeline
          </p>
        </div>
        <div className="page-header-actions">
          <button type="button" className="btn btn-secondary" onClick={handleReset}>
            <RotateCcw size={15} />
            <span>Reset Form</span>
          </button>
        </div>
      </div>

      <ErrorBanner title="Prediction service notice" message={apiError} variant="warning" />

      <form onSubmit={handleSubmit} noValidate style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
        <Card
          title="1. Customer Information"
          subtitle="Demographic and account tenure attributes"
        >
          <div className="form-grid">
            <FormField
              id="pred-customer-id"
              label="Customer Reference ID"
              hint="Optional — auto-generated if left blank"
            >
              <input
                id="pred-customer-id"
                type="text"
                className="form-input"
                placeholder="e.g. CUST-7590-VHVEG"
                value={form.customerID}
                onChange={(e) => updateField('customerID', e.target.value)}
              />
            </FormField>

            <FormField id="pred-gender" label="Gender" required>
              <select
                id="pred-gender"
                className="form-select"
                value={form.gender}
                onChange={(e) => updateField('gender', e.target.value)}
              >
                {TELCO_OPTIONS.gender.map((opt) => (
                  <option key={opt} value={opt}>{opt}</option>
                ))}
              </select>
            </FormField>

            <FormField
              id="pred-tenure"
              label="Tenure (Months)"
              required
              error={errors.tenure}
            >
              <input
                id="pred-tenure"
                type="number"
                min="0"
                max="120"
                className={`form-input ${errors.tenure ? 'has-error' : ''}`}
                value={form.tenure}
                onChange={(e) => updateField('tenure', e.target.value)}
              />
            </FormField>

            <FormField id="pred-partner" label="Partner" required>
              <select
                id="pred-partner"
                className="form-select"
                value={form.Partner}
                onChange={(e) => updateField('Partner', e.target.value)}
              >
                {TELCO_OPTIONS.yesNo.map((opt) => (
                  <option key={opt} value={opt}>{opt}</option>
                ))}
              </select>
            </FormField>

            <FormField id="pred-dependents" label="Dependents" required>
              <select
                id="pred-dependents"
                className="form-select"
                value={form.Dependents}
                onChange={(e) => updateField('Dependents', e.target.value)}
              >
                {TELCO_OPTIONS.yesNo.map((opt) => (
                  <option key={opt} value={opt}>{opt}</option>
                ))}
              </select>
            </FormField>

            <FormField id="pred-senior" label="Senior Citizen Status">
              <label className="checkbox-row" style={{ height: 38 }}>
                <input
                  id="pred-senior"
                  type="checkbox"
                  checked={Boolean(form.SeniorCitizen)}
                  onChange={(e) => updateField('SeniorCitizen', e.target.checked)}
                />
                <span>Customer is a senior citizen</span>
              </label>
            </FormField>
          </div>
        </Card>

        <Card
          title="2. Subscription Information"
          subtitle="Voice, internet connectivity, security, and streaming add-ons"
        >
          <div className="form-grid">
            <FormField id="pred-phone" label="Phone Service" required>
              <select
                id="pred-phone"
                className="form-select"
                value={form.PhoneService}
                onChange={(e) => updateField('PhoneService', e.target.value)}
              >
                {TELCO_OPTIONS.yesNo.map((opt) => (
                  <option key={opt} value={opt}>{opt}</option>
                ))}
              </select>
            </FormField>

            <FormField id="pred-lines" label="Multiple Lines" required>
              <select
                id="pred-lines"
                className="form-select"
                value={form.MultipleLines}
                onChange={(e) => updateField('MultipleLines', e.target.value)}
              >
                {TELCO_OPTIONS.multipleLines.map((opt) => (
                  <option key={opt} value={opt}>{opt}</option>
                ))}
              </select>
            </FormField>

            <FormField id="pred-internet" label="Internet Service" required error={errors.InternetService}>
              <select
                id="pred-internet"
                className="form-select"
                value={form.InternetService}
                onChange={(e) => updateField('InternetService', e.target.value)}
              >
                {TELCO_OPTIONS.internetService.map((opt) => (
                  <option key={opt} value={opt}>{opt}</option>
                ))}
              </select>
            </FormField>

            {[
              ['OnlineSecurity', 'Online Security'],
              ['OnlineBackup', 'Online Backup'],
              ['DeviceProtection', 'Device Protection'],
              ['TechSupport', 'Tech Support'],
              ['StreamingTV', 'Streaming TV'],
              ['StreamingMovies', 'Streaming Movies'],
            ].map(([fieldKey, label]) => (
              <FormField key={fieldKey} id={`pred-${fieldKey}`} label={label} required>
                <select
                  id={`pred-${fieldKey}`}
                  className="form-select"
                  value={form[fieldKey]}
                  onChange={(e) => updateField(fieldKey, e.target.value)}
                >
                  {TELCO_OPTIONS.internetAddon.map((opt) => (
                    <option key={opt} value={opt}>{opt}</option>
                  ))}
                </select>
              </FormField>
            ))}
          </div>
        </Card>

        <Card
          title="3. Billing Information"
          subtitle="Contract commitment, payment channel, and monthly/cumulative charges"
        >
          <div className="form-grid">
            <FormField id="pred-contract" label="Contract" required error={errors.Contract}>
              <select
                id="pred-contract"
                className="form-select"
                value={form.Contract}
                onChange={(e) => updateField('Contract', e.target.value)}
              >
                {TELCO_OPTIONS.contract.map((opt) => (
                  <option key={opt} value={opt}>{opt}</option>
                ))}
              </select>
            </FormField>

            <FormField id="pred-paperless" label="Paperless Billing" required>
              <select
                id="pred-paperless"
                className="form-select"
                value={form.PaperlessBilling}
                onChange={(e) => updateField('PaperlessBilling', e.target.value)}
              >
                {TELCO_OPTIONS.yesNo.map((opt) => (
                  <option key={opt} value={opt}>{opt}</option>
                ))}
              </select>
            </FormField>

            <FormField id="pred-payment" label="Payment Method" required error={errors.PaymentMethod}>
              <select
                id="pred-payment"
                className="form-select"
                value={form.PaymentMethod}
                onChange={(e) => updateField('PaymentMethod', e.target.value)}
              >
                {TELCO_OPTIONS.paymentMethod.map((opt) => (
                  <option key={opt} value={opt}>{opt}</option>
                ))}
              </select>
            </FormField>

            <FormField
              id="pred-monthly"
              label="Monthly Charges ($)"
              required
              error={errors.MonthlyCharges}
            >
              <input
                id="pred-monthly"
                type="number"
                step="0.01"
                min="0"
                className={`form-input ${errors.MonthlyCharges ? 'has-error' : ''}`}
                value={form.MonthlyCharges}
                onChange={(e) => updateField('MonthlyCharges', e.target.value)}
              />
            </FormField>

            <FormField
              id="pred-total"
              label="Total Charges ($)"
              required
              error={errors.TotalCharges}
            >
              <input
                id="pred-total"
                type="number"
                step="0.01"
                min="0"
                className={`form-input ${errors.TotalCharges ? 'has-error' : ''}`}
                value={form.TotalCharges}
                onChange={(e) => updateField('TotalCharges', e.target.value)}
              />
            </FormField>

            <div style={{ display: 'flex', alignItems: 'flex-end' }}>
              <button
                type="submit"
                className="btn btn-primary"
                disabled={loading}
                style={{ width: '100%' }}
              >
                <Sparkles size={16} />
                <span>{loading ? 'Running Prediction...' : 'Predict Churn Risk'}</span>
              </button>
            </div>
          </div>
        </Card>
      </form>

      <Card
        title="Prediction Output"
        subtitle="Real-time inference result from the FastAPI ML model"
        action={
          riskCategory && (
            <StatusBadge variant={getRiskVariant(riskCategory)}>
              {riskCategory} Risk
            </StatusBadge>
          )
        }
      >
        {!result ? (
          <EmptyState
            title="Awaiting model prediction"
            description="Complete the customer attributes above and submit to score churn probability through POST /api/predict."
          />
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
            <div className="grid-3">
              <div>
                <div className="kv-label">Customer Reference</div>
                <div className="kv-value">{result.customer_id || 'Generated'}</div>
              </div>
              <div>
                <div className="kv-label">Predicted Churn Probability</div>
                <div className="kv-value" style={{ fontSize: '1.35rem' }}>
                  {formatPercent(probability)}
                </div>
              </div>
              <div>
                <div className="kv-label">Model Version</div>
                <div className="kv-value">{result.model_version || '—'}</div>
              </div>
            </div>

            <div>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  fontSize: '0.78rem',
                  color: 'var(--color-text-secondary)',
                  marginBottom: 6,
                }}
              >
                <span>Low (&lt; 40%)</span>
                <span>Medium (40% – 69%)</span>
                <span>High (&ge; 70%)</span>
              </div>
              <div className="prob-bar-track">
                <div
                  className="prob-bar-fill"
                  style={{
                    width: `${Math.min(100, Math.max(0, probability * 100))}%`,
                    backgroundColor: riskColor,
                  }}
                />
              </div>
            </div>

            {Array.isArray(riskFactors) && riskFactors.length > 0 && (
              <div>
                <h3 className="card-title" style={{ marginBottom: 8 }}>
                  Top Contributing Factors
                </h3>
                <ul style={{ margin: 0, paddingLeft: 18, color: 'var(--color-text-secondary)' }}>
                  {riskFactors.map((item, idx) => (
                    <li key={idx}>
                      {typeof item === 'string'
                        ? item
                        : `${item.factor}${item.description ? ` — ${item.description}` : ''}`}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {Array.isArray(retentionActions) && retentionActions.length > 0 && (
              <div>
                <h3 className="card-title" style={{ marginBottom: 8 }}>
                  Suggested Retention Actions
                </h3>
                <ul style={{ margin: 0, paddingLeft: 18, color: 'var(--color-text-secondary)' }}>
                  {retentionActions.map((action, idx) => (
                    <li key={idx}>{action}</li>
                  ))}
                </ul>
              </div>
            )}

            <div className="notice-banner info">
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Info size={16} style={{ flexShrink: 0, color: 'var(--color-primary)' }} />
                <span>
                  This churn probability is a statistical estimate generated from historical patterns, not a guarantee that the customer will discontinue service.
                </span>
              </div>
            </div>
          </div>
        )}
      </Card>
    </div>
  );
}
