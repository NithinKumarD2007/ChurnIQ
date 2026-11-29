export default function StatCard({ label, value, meta, icon: Icon, badge }) {
  return (
    <div className="stat-card">
      <div className="stat-card-top">
        <span className="stat-label">{label}</span>
        {Icon && (
          <span className="stat-icon" aria-hidden="true">
            <Icon size={16} />
          </span>
        )}
      </div>
      <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 8 }}>
        <span className="stat-value">{value}</span>
        {badge}
      </div>
      {meta && <div className="stat-meta">{meta}</div>}
    </div>
  );
}
