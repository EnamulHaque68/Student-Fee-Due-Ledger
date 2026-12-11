import { NavLink, Outlet } from 'react-router-dom';
import { useBranchContext } from '../features/branches/BranchContext';
import { formatDhakaDateTime } from '../utils/dhakaTime';

export function MainLayout() {
  const dhakaNow = formatDhakaDateTime(new Date());
  const { branches, activeBranchId, setActiveBranchId, loading } = useBranchContext();

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="topbar-brand">
          <span className="brand-title">Student Fee &amp; Due Ledger</span>
          <span className="brand-sub">Onnorokom Projukti Limited</span>
        </div>

        <nav className="topbar-nav" aria-label="Primary navigation">
          <NavLink to="/" end>
            Overview
          </NavLink>
          <NavLink to="/setup">Setup (Admin)</NavLink>
          <NavLink to="/admission">Admission</NavLink>
          <NavLink to="/students">Student List</NavLink>
          <NavLink to="/collections">Daily Collection</NavLink>
        </nav>

        <div className="topbar-controls">
          <label className="branch-select-label" htmlFor="global-branch-select">
            Active Branch:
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
  );
}
