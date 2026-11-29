export default function LoadingState({ message = 'Loading data...' }) {
  return (
    <div className="state-box" role="status" aria-live="polite">
      <div className="spinner" aria-hidden="true" />
      <p className="state-box-text">{message}</p>
    </div>
  );
}
