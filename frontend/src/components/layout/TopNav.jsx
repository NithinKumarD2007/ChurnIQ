import { Bell, Menu, User } from 'lucide-react';
import StatusBadge from '../common/StatusBadge';

export default function TopNav({ title, subtitle, onMenuOpen }) {
  return (
    <header className="topnav">
      <div className="topnav-left">
        <button
          type="button"
          className="mobile-menu-btn"
          onClick={onMenuOpen}
          aria-label="Open navigation menu"
        >
          <Menu size={18} />
        </button>
        <div className="page-breadcrumb">
          <h1 className="page-title-nav">{title}</h1>
          {subtitle && <span className="page-subtitle-nav">{subtitle}</span>}
        </div>
      </div>

      <div className="topnav-right">
        <StatusBadge variant="neutral">Phase 1 Shell</StatusBadge>
        <button
          type="button"
          className="icon-btn"
          aria-label="System notifications"
          title="Notifications"
        >
          <Bell size={17} />
        </button>
        <div
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 8,
            padding: '6px 10px',
            border: '1px solid var(--color-border)',
            borderRadius: 'var(--radius-md)',
            fontSize: '0.825rem',
            color: 'var(--color-text-secondary)',
          }}
        >
          <User size={16} />
          <span>Auth pending (Phase 2/5)</span>
        </div>
      </div>
    </header>
  );
}
