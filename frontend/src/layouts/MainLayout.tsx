import { NavLink, Outlet } from 'react-router-dom';
import { formatDhakaDateTime } from '../utils/dhakaTime';

export function MainLayout() {
  const dhakaNow = formatDhakaDateTime(new Date());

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
            <select id="global-branch-select" disabled defaultValue="">
              <option value="">Branches loaded in Phase 05+</option>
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
