export const RISK_COLORS = {
  High: '#DC5555',
  Medium: '#D99A35',
  Low: '#269B70',
};

export const CHART_COLORS = {
  primary: '#0F766E',
  secondary: '#3B82F6',
  churned: '#DC5555',
  retained: '#269B70',
  medium: '#D99A35',
  muted: '#94A3B8',
};

export const DEFAULT_RISK_THRESHOLDS = {
  high: 0.7,
  medium: 0.4,
};

export const TELCO_OPTIONS = {
  gender: ['Female', 'Male'],
  yesNo: ['Yes', 'No'],
  multipleLines: ['No', 'Yes', 'No phone service'],
  internetService: ['DSL', 'Fiber optic', 'No'],
  internetAddon: ['No', 'Yes', 'No internet service'],
  contract: ['Month-to-month', 'One year', 'Two year'],
  paymentMethod: [
    'Electronic check',
    'Mailed check',
    'Bank transfer (automatic)',
    'Credit card (automatic)',
  ],
};

export const REQUIRED_BULK_COLUMNS = [
  'customerID',
  'gender',
  'SeniorCitizen',
  'Partner',
  'Dependents',
  'tenure',
  'PhoneService',
  'MultipleLines',
  'InternetService',
  'OnlineSecurity',
  'OnlineBackup',
  'DeviceProtection',
  'TechSupport',
  'StreamingTV',
  'StreamingMovies',
  'Contract',
  'PaperlessBilling',
  'PaymentMethod',
  'MonthlyCharges',
  'TotalCharges',
];

export const INITIAL_PREDICTION_FORM = {
  customerID: '',
  gender: 'Female',
  SeniorCitizen: false,
  Partner: 'No',
  Dependents: 'No',
  tenure: 12,
  PhoneService: 'Yes',
  MultipleLines: 'No',
  InternetService: 'Fiber optic',
  OnlineSecurity: 'No',
  OnlineBackup: 'No',
  DeviceProtection: 'No',
  TechSupport: 'No',
  StreamingTV: 'No',
  StreamingMovies: 'No',
  Contract: 'Month-to-month',
  PaperlessBilling: 'Yes',
  PaymentMethod: 'Electronic check',
  MonthlyCharges: 75.5,
  TotalCharges: 906.0,
};
