import { useState } from 'react';
import { Info } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import Sidebar from './Sidebar';
import TopNav from './TopNav';

export default function AppLayout({ title, subtitle, children }) {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const { authConfigured } = useAuth();

  return (
    <div className="app-shell">
      <Sidebar isOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} />
      <div className="main-wrapper">
        <TopNav
          title={title}
          subtitle={subtitle}
          onMenuOpen={() => setSidebarOpen(true)}
        />
        <main className="main-content">
          {!authConfigured && (
            <div className="notice-banner info">
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <Info size={17} style={{ flexShrink: 0, color: 'var(--color-primary)' }} />
                <span>
                  <strong>Historical Demo Architecture (Phase 2 Frontend):</strong>{' '}
                  No fabricated metrics are displayed. Live predictions and persistent customer records activate in Phases 3–5.
                </span>
              </div>
              <Link to="/login" className="btn btn-secondary btn-sm">
                View Auth Pages
              </Link>
            </div>
          )}
          {children}
        </main>
      </div>
    </div>
  );
}
