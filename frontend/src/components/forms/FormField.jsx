export default function FormField({
  id,
  label,
  required = false,
  error,
  hint,
  children,
}) {
  return (
    <div className="form-field">
      {label && (
        <label className="form-label" htmlFor={id}>
          {label}
          {required && <span className="form-required">*</span>}
        </label>
      )}
      {children}
      {error && (
        <span className="form-error" role="alert">
          {error}
        </span>
      )}
      {!error && hint && <span className="form-hint">{hint}</span>}
    </div>
  );
}
