import { useEffect, useState, type FormEvent } from 'react';
import {
  BarChart3,
  BookOpen,
  Building2,
  ChevronRight,
  Clock,
  ExternalLink,
  FileText,
  Landmark,
  LayoutDashboard,
  PanelLeft,
  Search,
  Settings,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useBranchContext } from '../features/branches/BranchContext';
import { cn } from '../lib/utils';
import { formatDhakaDateTime } from '../utils/dhakaTime';
import { getApiBaseUrl } from '../utils/env';

interface RouteMeta {
  title: string;
  breadcrumb: string[];
}

function resolveRouteMeta(pathname: string, search: string): RouteMeta {
  if (pathname === '/') {
    return { title: 'Dashboard', breadcrumb: ['Ledger', 'Dashboard'] };
  }
  if (pathname.startsWith('/setup')) {
    const tab = new URLSearchParams(search).get('tab');
    return {
      title: 'Setup Management',
      breadcrumb: [
        'Ledger',
        'Setup Management',
        tab === 'programs' ? 'Programs & Courses' : 'Branches',
      ],
    };
  }
  if (pathname.startsWith('/admission')) {
    return { title: 'Student Admission', breadcrumb: ['Ledger', 'Student Admission'] };
  }
  if (pathname === '/students') {
    return { title: 'Student List', breadcrumb: ['Ledger', 'Student List'] };
  }
  if (pathname === '/student-details' || pathname.startsWith('/students/')) {
    return { title: 'Student Details', breadcrumb: ['Ledger', 'Students', 'Student Details'] };
  }
  if (pathname.startsWith('/collections')) {
    return { title: 'Daily Collection', breadcrumb: ['Ledger', 'Daily Collection'] };
  }
  return { title: 'Dashboard', breadcrumb: ['Ledger', 'Dashboard'] };
}

export function MainLayout() {
  const dhakaNow = formatDhakaDateTime(new Date());
  const { branches, activeBranch, activeBranchId, setActiveBranchId, loading } = useBranchContext();
  const { pathname, search } = useLocation();
  const navigate = useNavigate();
  const [quickSearch, setQuickSearch] = useState('');
  const [desktopCollapsed, setDesktopCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  const routeMeta = resolveRouteMeta(pathname, search);
  const swaggerUrl = `${getApiBaseUrl()}/swagger`;
  const setupTab = new URLSearchParams(search).get('tab');

  useEffect(() => {
    setMobileOpen(false);
  }, [pathname, search]);

  function handleToggleSidebar() {
    const isMobile =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(max-width: 1023px)').matches;

    if (isMobile) {
      setMobileOpen((prev) => !prev);
    } else {
      setDesktopCollapsed((prev) => !prev);
    }
  }

  function handleQuickSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = quickSearch.trim();
    navigate(trimmed ? `/students?search=${encodeURIComponent(trimmed)}` : '/students');
  }

  const navLinkClass = (isActive: boolean) =>
    cn(
      'group relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors',
      isActive
        ? 'bg-blue-600 text-white shadow-sm'
        : 'text-slate-300 hover:bg-white/10 hover:text-white',
      desktopCollapsed && 'lg:justify-center lg:px-2',
    );

  return (
    <div className="min-h-screen bg-slate-50">
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-950/50 backdrop-blur-[1px] lg:hidden"
          onClick={() => setMobileOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Fixed Navy Sidebar */}
      <aside
        aria-label="Sidebar navigation"
        className={cn(
          'fixed inset-y-0 left-0 z-50 flex flex-col border-r border-[#1B2D63] bg-[#0F1E4A] text-white transition-all duration-200',
          desktopCollapsed ? 'lg:w-20' : 'lg:w-64',
          mobileOpen ? 'w-64 translate-x-0' : 'w-64 -translate-x-full lg:translate-x-0',
        )}
      >
        <div className="flex h-16 shrink-0 items-center justify-between border-b border-white/10 px-4">
          <Link to="/" className="flex items-center gap-3 overflow-hidden text-white no-underline">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-600 shadow-md shadow-blue-900/40">
              <Landmark className="h-5 w-5 text-white" aria-hidden="true" />
            </div>
            <div className={cn('min-w-0', desktopCollapsed && 'lg:hidden')}>
              <div className="truncate text-sm font-bold leading-tight text-white">
                Student Fee &amp; Due Ledger
              </div>
              <div className="truncate text-[11px] text-slate-300">Onnorokom Projukti</div>
            </div>
          </Link>

          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            aria-label="Close navigation menu"
            className="rounded-lg p-1.5 text-slate-300 hover:bg-white/10 hover:text-white lg:hidden"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto px-3 py-4">
          <nav className="space-y-1" aria-label="Primary navigation">
            <NavLink
              to="/"
              end
              title="Dashboard"
              className={({ isActive }) => navLinkClass(isActive)}
            >
              <LayoutDashboard className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className={cn(desktopCollapsed && 'lg:sr-only')}>Dashboard</span>
            </NavLink>

            <div>
              <NavLink
                to="/setup"
                title="Setup Management"
                className={({ isActive }) => navLinkClass(isActive)}
              >
                <Settings className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className={cn(desktopCollapsed && 'lg:sr-only')}>Setup Management</span>
              </NavLink>

              <div
                className={cn(
                  'ml-4 mt-1 space-y-1 border-l border-white/15 pl-3',
                  desktopCollapsed && 'lg:hidden',
                )}
              >
                <Link
                  to="/setup?tab=branches"
                  className={cn(
                    'flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors',
                    pathname.startsWith('/setup') && setupTab !== 'programs'
                      ? 'bg-white/10 text-white'
                      : 'text-slate-300 hover:bg-white/5 hover:text-white',
                  )}
                >
                  <Building2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>Branches</span>
                </Link>
                <Link
                  to="/setup?tab=programs"
                  className={cn(
                    'flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors',
                    pathname.startsWith('/setup') && setupTab === 'programs'
                      ? 'bg-white/10 text-white'
                      : 'text-slate-300 hover:bg-white/5 hover:text-white',
                  )}
                >
                  <BookOpen className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>Programs &amp; Courses</span>
                </Link>
              </div>
            </div>

            <NavLink
              to="/admission"
              title="Student Admission"
              className={({ isActive }) => navLinkClass(isActive)}
            >
              <UserPlus className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className={cn(desktopCollapsed && 'lg:sr-only')}>Student Admission</span>
            </NavLink>

            <NavLink
              to="/students"
              end
              title="Student List"
              className={({ isActive }) => navLinkClass(isActive)}
            >
              <Users className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className={cn(desktopCollapsed && 'lg:sr-only')}>Student List</span>
            </NavLink>

            <NavLink
              to="/student-details"
              title="Student Details"
              className={({ isActive }) =>
                navLinkClass(isActive || pathname.startsWith('/students/'))
              }
            >
              <FileText className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className={cn(desktopCollapsed && 'lg:sr-only')}>Student Details</span>
            </NavLink>

            <NavLink
              to="/collections"
              title="Daily Collection"
              className={({ isActive }) => navLinkClass(isActive)}
            >
              <BarChart3 className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className={cn(desktopCollapsed && 'lg:sr-only')}>Daily Collection</span>
            </NavLink>
          </nav>

          {/* Compact Branch Context Box */}
          <div
            className={cn(
              'rounded-xl border border-white/15 bg-white/5 p-3 text-xs',
              desktopCollapsed && 'lg:hidden',
            )}
          >
            <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-blue-200">
              <span>Active Counter</span>
              {activeBranch && (
                <span className="rounded bg-blue-500/30 px-1.5 py-0.5 font-mono text-[11px] text-white">
                  {activeBranch.code}
                </span>
              )}
            </div>
            <div className="mt-1 truncate text-sm font-semibold text-white">
              {activeBranch ? activeBranch.name : 'No branch configured'}
            </div>
            <p className="mt-1 text-[11px] leading-relaxed text-slate-300">
              {activeBranch
                ? `Receipts issue as ${activeBranch.code}XXXXXXX.`
                : 'Add a branch in Setup to begin.'}
            </p>
            <Link
              to="/setup?tab=branches"
              className="mt-2.5 flex w-full items-center justify-center rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-blue-500"
            >
              Manage Branches
            </Link>
          </div>
        </div>

        <div className="border-t border-white/10 p-3">
          <a
            href={swaggerUrl}
            target="_blank"
            rel="noreferrer"
            title="Swagger API Docs"
            className={cn(
              'flex items-center gap-3 rounded-xl px-3 py-2 text-xs font-medium text-slate-300 transition-colors hover:bg-white/10 hover:text-white',
              desktopCollapsed && 'lg:justify-center lg:px-2',
            )}
          >
            <ExternalLink className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className={cn(desktopCollapsed && 'lg:sr-only')}>Swagger API Docs</span>
          </a>
        </div>
      </aside>

      {/* Main Content Workspace */}
      <div
        className={cn(
          'flex min-h-screen flex-col transition-all duration-200',
          desktopCollapsed ? 'lg:pl-20' : 'lg:pl-64',
        )}
      >
        {/* Fixed Top Header Bar */}
        <header
          className={cn(
            'fixed right-0 top-0 z-30 border-b border-slate-200/90 bg-white/95 backdrop-blur transition-all duration-200',
            desktopCollapsed ? 'left-0 lg:left-20' : 'left-0 lg:left-64',
          )}
        >
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 sm:px-6">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={handleToggleSidebar}
                aria-label="Toggle navigation menu"
                aria-expanded={mobileOpen || !desktopCollapsed}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-700 transition-colors hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700"
              >
                <PanelLeft className="h-4 w-4" aria-hidden="true" />
              </button>

              <div>
                <h1 className="text-base font-bold leading-tight text-slate-900 sm:text-lg">
                  {routeMeta.title}
                </h1>
                <nav
                  aria-label="Breadcrumb"
                  className="hidden items-center gap-1 text-xs text-slate-500 sm:flex"
                >
                  {routeMeta.breadcrumb.map((crumb, idx) => (
                    <span key={crumb} className="inline-flex items-center gap-1">
                      {idx > 0 && <ChevronRight className="h-3 w-3 text-slate-400" />}
                      <span
                        className={
                          idx === routeMeta.breadcrumb.length - 1 ? 'font-medium text-blue-600' : ''
                        }
                      >
                        {crumb}
                      </span>
                    </span>
                  ))}
                </nav>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <form
                onSubmit={handleQuickSearch}
                role="search"
                className="relative hidden items-center md:flex"
              >
                <Search
                  className="pointer-events-none absolute left-3 h-3.5 w-3.5 text-slate-400"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={quickSearch}
                  onChange={(e) => setQuickSearch(e.target.value)}
                  placeholder="Search student or mobile..."
                  aria-label="Quick search students"
                  className="h-9 w-52 rounded-full border border-slate-200 bg-slate-50 pl-8 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                />
              </form>

              <label
                htmlFor="global-branch-select"
                className="flex h-9 items-center gap-2 rounded-full border border-slate-200 bg-slate-50 px-3 text-xs font-medium text-slate-600"
              >
                <span className="hidden sm:inline">Active Branch:</span>
                <select
                  id="global-branch-select"
                  value={activeBranchId}
                  onChange={(e) => setActiveBranchId(e.target.value)}
                  disabled={loading || branches.length === 0}
                  className="max-w-[170px] bg-transparent font-semibold text-slate-900 focus:outline-none disabled:opacity-60"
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

              <span
                title="Bangladesh Standard Time (UTC+6)"
                className="hidden h-9 items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-3 text-xs font-medium text-slate-600 xl:inline-flex"
              >
                <Clock className="h-3.5 w-3.5 text-blue-600" aria-hidden="true" />
                <span>BDT (UTC+6): {dhakaNow}</span>
              </span>
            </div>
          </div>
        </header>

        {/* Offset content below fixed top header */}
        <main className="mx-auto w-full max-w-[1360px] flex-1 px-4 pb-10 pt-24 sm:px-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
