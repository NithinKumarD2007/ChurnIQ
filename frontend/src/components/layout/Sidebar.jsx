import { NavLink } from 'react-router-dom';
import {
  Activity,
  BarChart3,
  BrainCircuit,
  FileSpreadsheet,
  History,
  LayoutDashboard,
  Settings,
  UserCheck,
  Users,
  X,
} from 'lucide-react';

export const NAV_ITEMS = [
  { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/customers', label: 'Customers', icon: Users },
  { to: '/predict', label: 'Churn Prediction', icon: UserCheck },
  { to: '/bulk-analysis', label: 'Bulk Analysis', icon: FileSpreadsheet },
  { to: '/analytics', label: 'Analytics', icon: BarChart3 },
  { to: '/model-insights', label: 'Model Insights', icon: BrainCircuit },
  { to: '/history', label: 'Prediction History', icon: History },
  { to: '/settings', label: 'Settings', icon: Settings },
];

export default function Sidebar({ isOpen, onClose }) {
  return (
    <>
      <div
        className={`sidebar-backdrop ${isOpen ? 'open' : ''}`}
        onClick={onClose}
        aria-hidden="true"
      />
      <aside className={`sidebar ${isOpen ? 'open' : ''}`} aria-label="Primary Navigation">
        <div className="sidebar-header">
          <NavLink to="/dashboard" className="brand-mark" onClick={onClose}>
            <span className="brand-icon">
              <Activity size={18} />
            </span>
            <span>ChurnIQ</span>
          </NavLink>
          <button
            type="button"
            className="mobile-menu-btn"
            onClick={onClose}
            aria-label="Close navigation menu"
          >
            <X size={18} />
          </button>
        </div>

        <nav className="sidebar-nav">
          <div className="sidebar-section-label">Intelligence</div>
          {NAV_ITEMS.slice(0, 6).map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              onClick={onClose}
              className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
            >
              <Icon size={18} />
              <span>{label}</span>
            </NavLink>
          ))}

          <div className="sidebar-section-label" style={{ marginTop: 12 }}>
            Workspace
          </div>
          {NAV_ITEMS.slice(6).map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              onClick={onClose}
              className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
            >
              <Icon size={18} />
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>

        <div className="sidebar-footer">
          <div style={{ fontWeight: 600, color: 'var(--color-text-primary)' }}>
            ChurnIQ Platform
          </div>
          <div style={{ marginTop: 2 }}>Historical Telco Demo Environment</div>
        </div>
      </aside>
    </>
  );
}
