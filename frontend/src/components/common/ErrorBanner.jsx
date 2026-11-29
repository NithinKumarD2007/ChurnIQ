import { AlertCircle, RefreshCw } from 'lucide-react';

export default function ErrorBanner({
  title = 'Unable to load data',
  message,
  onRetry,
  variant = 'error',
}) {
  if (!message) return null;

  return (
    <div className={`notice-banner ${variant}`} role="alert">
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10 }}>
        <AlertCircle size={18} style={{ flexShrink: 0, marginTop: 1 }} />
        <div>
          <strong style={{ display: 'block', marginBottom: 2 }}>{title}</strong>
          <span>{message}</span>
        </div>
      </div>
      {onRetry && (
        <button type="button" className="btn btn-secondary btn-sm" onClick={onRetry}>
          <RefreshCw size={14} />
          <span>Retry</span>
        </button>
      )}
    </div>
  );
}
