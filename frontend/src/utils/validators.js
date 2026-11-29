export function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email || '').trim());
}

export function validateLoginForm({ email, password }) {
  const errors = {};
  if (!isValidEmail(email)) {
    errors.email = 'Enter a valid email address.';
  }
  if (!password || password.length < 6) {
    errors.password = 'Password must be at least 6 characters.';
  }
  return errors;
}

export function validateRegisterForm({ fullName, email, password, confirmPassword }) {
  const errors = {};
  if (!fullName || fullName.trim().length < 2) {
    errors.fullName = 'Full name must be at least 2 characters.';
  }
  if (!isValidEmail(email)) {
    errors.email = 'Enter a valid email address.';
  }
  if (!password || password.length < 8) {
    errors.password = 'Password must be at least 8 characters.';
  }
  if (password !== confirmPassword) {
    errors.confirmPassword = 'Passwords do not match.';
  }
  return errors;
}

export function validatePredictionForm(form) {
  const errors = {};
  const tenure = Number(form.tenure);
  const monthlyCharges = Number(form.monthlyCharges ?? form.MonthlyCharges);
  const totalCharges = Number(form.totalCharges ?? form.TotalCharges);

  if (Number.isNaN(tenure) || tenure < 0 || tenure > 120) {
    errors.tenure = 'Tenure must be between 0 and 120 months.';
  }
  if (Number.isNaN(monthlyCharges) || monthlyCharges <= 0 || monthlyCharges > 1000) {
    errors.MonthlyCharges = 'Monthly charges must be between $0.01 and $1,000.';
  }
  if (Number.isNaN(totalCharges) || totalCharges < 0) {
    errors.TotalCharges = 'Total charges cannot be negative.';
  }
  if (!form.Contract) {
    errors.Contract = 'Contract type is required.';
  }
  if (!form.InternetService) {
    errors.InternetService = 'Internet service is required.';
  }
  if (!form.PaymentMethod) {
    errors.PaymentMethod = 'Payment method is required.';
  }
  return errors;
}
