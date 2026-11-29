import { Inbox } from 'lucide-react';

export default function EmptyState({
  icon: Icon = Inbox,
  title = 'No records found',
  description,
  action,
}) {
  return (
    <div className="state-box">
      <div className="state-box-icon" aria-hidden="true">
        <Icon size={20} />
      </div>
      <h3 className="state-box-title">{title}</h3>
      {description && <p className="state-box-text">{description}</p>}
      {action && <div style={{ marginTop: 6 }}>{action}</div>}
    </div>
  );
}
