import { useState, type FormEvent } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useBranchContext } from '../features/branches/BranchContext';
import { formatDhakaDateTime } from '../utils/dhakaTime';
import { getApiBaseUrl } from '../utils/env';

function resolvePageTitle(pathname: string): string {
  if (pathname === '/') return 'Dashboard';
  if (pathname.startsWith('/setup')) return 'Setup (Admin)';
  if (pathname.startsWith('/admission')) return 'Student Admission';
  if (pathname === '/students') return 'Student List';
  if (pathname.startsWith('/students/')) return 'Student Details';
  if (pathname.startsWith('/collections')) return 'Daily Collection';
  return 'Dashboard';
}

export function MainLayout() {
  const dhakaNow = formatDhakaDateTime(new Date());
  const { branches, activeBranch, activeBranchId, setActiveBranchId, loading } = useBranchContext();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const [quickSearch, setQuickSearch] = useState('');

  const pageTitle = resolvePageTitle(pathname);
  const swaggerUrl = `${getApiBaseUrl()}/swagger`;

  function handleQuickSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = quickSearch.trim();
    navigate(trimmed ? `/students?search=${encodeURIComponent(trimmed)}` : '/students');
  }

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="sidebar-brand">
          <div className="brand-logo" aria-hidden="true">
            <svg
              viewBox="0 0 24 24"
              width="20"
              height="20"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
            >
              <path d="M4 17l6-6 4 4 6-8" strokeLinecap="round" strokeLinejoin="round" />
              <path d="M16 7h4v4" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </div>
          <div className="topbar-brand">
            <span className="brand-title">FeeLedger</span>
            <span className="brand-sub">Onnorokom Projukti</span>
          </div>
        </div>

        <nav className="sidebar-nav" aria-label="Primary navigation">
          <NavLink to="/" end>
            <svg
              viewBox="0 0 24 24"
              width="18"
              height="18"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.9"
              aria-hidden="true"
            >
              <rect x="3" y="3" width="7" height="7" rx="1.5" />
              <rect x="14" y="3" width="7" height="7" rx="1.5" />
              <rect x="3" y="14" width="7" height="7" rx="1.5" />
              <rect x="14" y="14" width="7" height="7" rx="1.5" />
            </svg>
            <span>Overview</span>
          </NavLink>

          <NavLink to="/setup">
            <svg
              viewBox="0 0 24 24"
              width="18"
              height="18"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.9"
              aria-hidden="true"
            >
              <path d="M12 3l7 4v5c0 5-3.5 8-7 9-3.5-1-7-4-7-9V7l7-4z" />
            </svg>
            <span>Setup (Admin)</span>
          </NavLink>

          <NavLink to="/admission">
            <svg
              viewBox="0 0 24 24"
              width="18"
              height="18"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.9"
              aria-hidden="true"
            >
              <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
              <circle cx="9" cy="7" r="4" />
              <path d="M19 8v6M22 11h-6" strokeLinecap="round" />
            </svg>
            <span>Admission</span>
          </NavLink>

          <NavLink to="/students">
            <svg
              viewBox="0 0 24 24"
              width="18"
              height="18"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.9"
              aria-hidden="true"
            >
              <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
              <circle cx="9" cy="7" r="4" />
              <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
              <path d="M16 3.13a4 4 0 0 1 0 7.75" />
            </svg>
            <span>Student List</span>
          </NavLink>

          <NavLink to="/collections">
            <svg
              viewBox="0 0 24 24"
              width="18"
              height="18"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.9"
              aria-hidden="true"
            >
              <path d="M3 3v18h18" strokeLinecap="round" />
              <path d="M7 15l4-4 4 3 5-6" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            <span>Daily Collection</span>
          </NavLink>
        </nav>

        <div className="sidebar-spacer" />

        <div className="sidebar-promo">
          <div className="sidebar-promo-badge">
            {activeBranch ? `Code ${activeBranch.code}` : 'Setup Required'}
          </div>
          <h4>{activeBranch ? activeBranch.name : 'Active Cashier Counter'}</h4>
          <p className="muted">
            {activeBranch
              ? `10-digit receipts use prefix ${activeBranch.code}XXXXXXX.`
              : 'Create a branch first to issue sequential 10-digit receipts.'}
          </p>
          <Link to="/setup" className="btn-primary sidebar-promo-btn">
            Manage Branches
          </Link>
        </div>

        <div className="sidebar-footer">
          <span className="sidebar-section-label">SYSTEM</span>
          <a href={swaggerUrl} target="_blank" rel="noreferrer" className="sidebar-utility-link">
            <svg
              viewBox="0 0 24 24"
              width="16"
              height="16"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.9"
              aria-hidden="true"
            >
              <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
              <path d="M14 2v6h6M9 13h6M9 17h4" />
            </svg>
            <span>Swagger API Docs</span>
          </a>
        </div>
      </aside>

      <div className="workspace">
        <header className="topbar">
          <div className="topbar-left">
            <h1 className="topbar-title">{pageTitle}</h1>
          </div>

          <div className="topbar-controls">
            <form onSubmit={handleQuickSearch} className="topbar-search" role="search">
              <svg
                viewBox="0 0 24 24"
                width="16"
                height="16"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                aria-hidden="true"
              >
                <circle cx="11" cy="11" r="7" />
                <path d="M21 21l-4.35-4.35" strokeLinecap="round" />
              </svg>
              <input
                type="search"
                value={quickSearch}
                onChange={(e) => setQuickSearch(e.target.value)}
                placeholder="Search students, mobile..."
                aria-label="Quick search students"
              />
            </form>

            <label className="branch-select-label" htmlFor="global-branch-select">
              <span>Active Branch:</span>
              <select
                id="global-branch-select"
                value={activeBranchId}
                onChange={(e) => setActiveBranchId(e.target.value)}
                disabled={loading || branches.length === 0}
              >
                {branches.length === 0 ? (
                  <option value="">{loading ? 'Loading branches...' : 'No branches yet'}</option>
                ) : (
                  branches.map((branch) => (
                    <option key={branch.id} value={branch.id}>
                      [{branch.code}] {branch.name}
                    </option>
                  ))
                )}
              </select>
            </label>

            <span className="dhaka-clock" title="Bangladesh Standard Time (UTC+6)">
              BDT (UTC+6): {dhakaNow}
            </span>
          </div>
        </header>

        <main className="main-content">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
