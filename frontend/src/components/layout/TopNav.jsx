import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Bell,
  ChevronDown,
  LogIn,
  LogOut,
  Menu,
  Search,
  Settings,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import StatusBadge from '../common/StatusBadge';

export default function TopNav({ title, subtitle, onMenuOpen }) {
  const { user, isAuthenticated, authConfigured, logout } = useAuth();
  const navigate = useNavigate();
  const [searchTerm, setSearchTerm] = useState('');
  const [menuOpen, setMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);

  function handleSearchSubmit(event) {
    event.preventDefault();
    const trimmed = searchTerm.trim();
    if (!trimmed) {
      navigate('/customers');
      return;
    }
    navigate(`/customers?search=${encodeURIComponent(trimmed)}`);
  }

  async function handleLogout() {
    setMenuOpen(false);
    await logout();
    navigate('/login');
  }

  const displayName = user?.full_name || user?.email || 'Workspace Preview';
  const initials = displayName.slice(0, 2).toUpperCase();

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
        <form className="topnav-search" onSubmit={handleSearchSubmit}>
          <Search size={15} className="topnav-search-icon" />
          <input
            type="search"
            className="topnav-search-input"
            placeholder="Search customer ID..."
            aria-label="Global customer ID search"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
        </form>

        <div className="profile-menu-wrapper">
          <button
            type="button"
            className="icon-btn"
            aria-label="System notifications"
            onClick={() => {
              setNotifOpen((prev) => !prev);
              setMenuOpen(false);
            }}
          >
            <Bell size={17} />
            <span className="notification-dot" />
          </button>

          {notifOpen && (
            <div className="dropdown-menu" style={{ minWidth: 270 }}>
              <div className="dropdown-header">
                <strong style={{ fontSize: '0.825rem' }}>Platform Status</strong>
              </div>
              <div style={{ padding: '8px 10px', fontSize: '0.8rem', color: 'var(--color-text-secondary)' }}>
                {authConfigured
                  ? 'Supabase authentication active.'
                  : 'Phase 2 UI active. ML training (Phase 3), API endpoints (Phase 4), and Supabase Auth (Phase 5) are scheduled next.'}
              </div>
            </div>
          )}
        </div>

        <div className="profile-menu-wrapper">
          <button
            type="button"
            className="profile-trigger"
            onClick={() => {
              setMenuOpen((prev) => !prev);
              setNotifOpen(false);
            }}
          >
            <span className="profile-avatar">{initials}</span>
            <span>{displayName}</span>
            <ChevronDown size={14} />
          </button>

          {menuOpen && (
            <div className="dropdown-menu">
              <div className="dropdown-header">
                <div style={{ fontWeight: 600, fontSize: '0.825rem' }}>{displayName}</div>
                <div style={{ marginTop: 4 }}>
                  <StatusBadge variant={isAuthenticated ? 'success' : 'neutral'}>
                    {isAuthenticated ? 'Authenticated' : 'Auth Pending (Phase 5)'}
                  </StatusBadge>
                </div>
              </div>
              <button
                type="button"
                className="dropdown-item"
                onClick={() => {
                  setMenuOpen(false);
                  navigate('/settings');
                }}
              >
                <Settings size={15} />
                <span>Settings</span>
              </button>
              {isAuthenticated ? (
                <button
                  type="button"
                  className="dropdown-item danger"
                  onClick={handleLogout}
                >
                  <LogOut size={15} />
                  <span>Logout</span>
                </button>
              ) : (
                <button
                  type="button"
                  className="dropdown-item"
                  onClick={() => {
                    setMenuOpen(false);
                    navigate('/login');
                  }}
                >
                  <LogIn size={15} />
                  <span>Sign In Page</span>
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
