import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ErrorAlert } from '../components/ErrorAlert';
import { HealthStatusBanner } from '../components/HealthStatusBanner';
import { LoadingState } from '../components/LoadingState';
import { useBranchContext } from '../features/branches/BranchContext';
import { getDailyCollection } from '../features/collections/collectionsApi';
import type { DailyCollectionReport } from '../features/collections/types';
import { getPrograms } from '../features/programs/programsApi';
import type { Program } from '../features/programs/types';
import { getStudents } from '../features/students/studentsApi';
import type { StudentListItem } from '../features/students/types';
import { formatTaka } from '../utils/currency';
import { formatDhakaDateTime, getTodayDhakaDate } from '../utils/dhakaTime';
import { getApiBaseUrl } from '../utils/env';

type ChartDimension = 'program' | 'branch';

interface ChartBarGroup {
  label: string;
  payable: number;
  collected: number;
}

export function OverviewPage() {
  const { branches, activeBranch, activeBranchId } = useBranchContext();
  const [students, setStudents] = useState<StudentListItem[]>([]);
  const [programs, setPrograms] = useState<Program[]>([]);
  const [todayReport, setTodayReport] = useState<DailyCollectionReport | null>(null);
  const [chartDimension, setChartDimension] = useState<ChartDimension>('program');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const todayDhaka = getTodayDhakaDate();

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      const [studentList, programList, collection] = await Promise.all([
        getStudents(),
        getPrograms(),
        activeBranchId
          ? getDailyCollection(activeBranchId, todayDhaka).catch(() => null)
          : Promise.resolve(null),
      ]);

      setStudents(studentList);
      setPrograms(programList);
      setTodayReport(collection);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to load dashboard metrics from the backend.',
      );
    } finally {
      setLoading(false);
    }
  }, [activeBranchId, todayDhaka]);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  const totals = useMemo(() => {
    let receivable = 0;
    let collected = 0;
    let due = 0;

    for (const s of students) {
      receivable += s.totalPayable;
      collected += s.totalPaid;
      due += s.due;
    }

    return {
      receivable,
      collected,
      due,
      todayNet: todayReport?.netCollection ?? 0,
      todayGross: todayReport?.grossCollection ?? 0,
      todayReversals: todayReport?.totalReversal ?? 0,
    };
  }, [students, todayReport]);

  const chartBars = useMemo<ChartBarGroup[]>(() => {
    const grouped = new Map<string, ChartBarGroup>();

    for (const student of students) {
      const rawLabel = chartDimension === 'program' ? student.programName : student.branchName;
      const existing = grouped.get(rawLabel) ?? { label: rawLabel, payable: 0, collected: 0 };
      existing.payable += student.totalPayable;
      existing.collected += student.totalPaid;
      grouped.set(rawLabel, existing);
    }

    return Array.from(grouped.values()).slice(0, 8);
  }, [students, chartDimension]);

  const maxChartValue = useMemo(() => {
    const peak = chartBars.reduce((max, item) => Math.max(max, item.payable, item.collected), 0);
    return peak > 0 ? peak : 1;
  }, [chartBars]);

  const recentPayments = useMemo(() => {
    if (!todayReport) return [];
    return [...todayReport.payments]
      .sort((a, b) => b.receivedAt.localeCompare(a.receivedAt))
      .slice(0, 6);
  }, [todayReport]);

  const swaggerUrl = `${getApiBaseUrl()}/swagger`;

  return (
    <div className="page-stack dashboard-root">
      <ErrorAlert message={error} onRetry={() => void loadDashboard()} />

      <section className="kpi-strip" aria-label="Financial Summary KPIs">
        <article className="kpi-card">
          <div className="kpi-icon kpi-icon-indigo" aria-hidden="true">
            ৳
          </div>
          <div className="kpi-meta">
            <span className="kpi-label">Total Receivable</span>
            <strong className="kpi-value">{formatTaka(totals.receivable)}</strong>
          </div>
        </article>

        <article className="kpi-card">
          <div className="kpi-icon kpi-icon-violet" aria-hidden="true">
            ✓
          </div>
          <div className="kpi-meta">
            <span className="kpi-label">Total Collected</span>
            <strong className="kpi-value">{formatTaka(totals.collected)}</strong>
          </div>
        </article>

        <article className="kpi-card">
          <div className="kpi-icon kpi-icon-sky" aria-hidden="true">
            ◷
          </div>
          <div className="kpi-meta">
            <span className="kpi-label">Outstanding Due</span>
            <strong className="kpi-value">{formatTaka(totals.due)}</strong>
          </div>
        </article>

        <article className="kpi-card">
          <div className="kpi-icon kpi-icon-teal" aria-hidden="true">
            ⇄
          </div>
          <div className="kpi-meta">
            <span className="kpi-label">Today Net ({todayDhaka})</span>
            <strong className="kpi-value">{formatTaka(totals.todayNet)}</strong>
          </div>
        </article>

        <article className="kpi-card">
          <div className="kpi-icon kpi-icon-amber" aria-hidden="true">
            ★
          </div>
          <div className="kpi-meta">
            <span className="kpi-label">Students · Programs</span>
            <strong className="kpi-value">
              {students.length} · {programs.length}
            </strong>
          </div>
        </article>
      </section>

      {loading && <LoadingState message="Loading live student ledger & collection metrics..." />}

      <div className="dashboard-grid">
        <div className="dashboard-main-col">
          <section className="card analytics-card" aria-label="Analytics and Collection Insights">
            <div className="card-header">
              <div>
                <h2>Analytics &amp; Collection Insights</h2>
                <p className="muted">
                  Live ledger comparison across admitted fees vs valid non-reversed collections.
                </p>
              </div>
              <div className="analytics-controls">
                <div className="chart-legend">
                  <span className="legend-item">
                    <i className="legend-dot legend-dot-navy" /> Payable
                  </span>
                  <span className="legend-item">
                    <i className="legend-dot legend-dot-teal" /> Collected
                  </span>
                </div>
                <select
                  aria-label="Chart grouping"
                  className="pill-select"
                  value={chartDimension}
                  onChange={(e) => setChartDimension(e.target.value as ChartDimension)}
                >
                  <option value="program">By Program</option>
                  <option value="branch">By Branch</option>
                </select>
              </div>
            </div>

            {chartBars.length === 0 ? (
              <div className="empty-state">
                No admitted student fee records yet. <Link to="/admission">Admit a student</Link> to
                visualize fee vs collection bars.
              </div>
            ) : (
              <div
                className="bar-chart-frame"
                role="img"
                aria-label="Payable versus collected bar chart"
              >
                <div className="bar-chart-grid">
                  {chartBars.map((group) => {
                    const payablePct = Math.max(
                      8,
                      Math.round((group.payable / maxChartValue) * 100),
                    );
                    const collectedPct =
                      group.collected > 0
                        ? Math.max(8, Math.round((group.collected / maxChartValue) * 100))
                        : 4;
                    return (
                      <div key={group.label} className="bar-group">
                        <div className="bar-pair">
                          <div
                            className="bar-fill bar-fill-navy"
                            style={{ height: `${payablePct}%` }}
                            title={`${group.label} Payable: ${formatTaka(group.payable)}`}
                          />
                          <div
                            className="bar-fill bar-fill-teal"
                            style={{ height: `${collectedPct}%` }}
                            title={`${group.label} Collected: ${formatTaka(group.collected)}`}
                          />
                        </div>
                        <span className="bar-label" title={group.label}>
                          {group.label.length > 14 ? `${group.label.slice(0, 12)}…` : group.label}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </section>

          <section className="card" aria-label="Recent Payments">
            <div className="card-header">
              <div>
                <h2>Recent Branch Payments</h2>
                <p className="muted">
                  Today ({todayDhaka}, Asia/Dhaka) for{' '}
                  <strong>
                    {activeBranch
                      ? `[${activeBranch.code}] ${activeBranch.name}`
                      : 'Selected Branch'}
                  </strong>
                </p>
              </div>
              <div className="header-actions-inline">
                <Link to="/collections" className="btn-secondary">
                  Daily Report
                </Link>
                <Link to="/students" className="btn-secondary">
                  All Students
                </Link>
              </div>
            </div>

            {recentPayments.length === 0 ? (
              <div className="empty-state">
                No payments recorded today at this branch yet.{' '}
                <Link to="/students">Select a student</Link> to collect fees or view older dates in{' '}
                <Link to="/collections">Daily Collection</Link>.
              </div>
            ) : (
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Time (BDT)</th>
                      <th>Receipt No</th>
                      <th>Student</th>
                      <th>Amount</th>
                      <th>Status</th>
                      <th>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {recentPayments.map((p) => (
                      <tr key={p.paymentId}>
                        <td>{formatDhakaDateTime(p.receivedAt)}</td>
                        <td>
                          <code>{p.receiptNumber}</code>
                        </td>
                        <td>{p.studentName}</td>
                        <td>
                          <strong>{formatTaka(p.amount)}</strong>
                        </td>
                        <td>
                          <span className={p.isReversed ? 'badge-reversed' : 'badge-paid'}>
                            {p.isReversed ? 'Reversed' : 'Collected'}
                          </span>
                        </td>
                        <td>
                          <Link to={`/students/${p.studentId}`} className="btn-secondary">
                            Ledger
                          </Link>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>

        <aside className="dashboard-side-col">
          <section className="card side-branch-panel" aria-label="Active Branch Card">
            <div className="side-card-head">
              <h3>Active Branch Account</h3>
              <span className="muted">{branches.length} Configured</span>
            </div>

            <div className="branch-gradient-card">
              <div className="gradient-card-top">
                <span>Today&apos;s Net Collection</span>
                <span className="gradient-pill">Active</span>
              </div>
              <div className="gradient-card-amount">{formatTaka(totals.todayNet)}</div>
              <div className="gradient-card-sub">
                Gross {formatTaka(totals.todayGross)} · Reversed {formatTaka(totals.todayReversals)}
              </div>
              <div className="gradient-card-bottom">
                <span>
                  {activeBranch
                    ? `${activeBranch.code} •••• •••• ••${activeBranch.code.slice(-2)}`
                    : '000 •••• •••• ••••'}
                </span>
                <span>{activeBranch ? activeBranch.name : 'No Branch'}</span>
              </div>
            </div>

            <Link to="/setup" className="btn-secondary full-width-btn">
              + Add or Manage Branches
            </Link>
          </section>

          <section className="card" aria-label="Quick Actions">
            <div className="side-card-head">
              <h3>Quick Actions</h3>
            </div>
            <div className="quick-actions-grid">
              <Link to="/admission" className="quick-tile">
                <span className="quick-tile-icon">+</span>
                <span>Admit Student</span>
              </Link>
              <Link to="/students" className="quick-tile">
                <span className="quick-tile-icon">৳</span>
                <span>Take Payment</span>
              </Link>
              <Link to="/collections" className="quick-tile">
                <span className="quick-tile-icon">▤</span>
                <span>Daily Report</span>
              </Link>
              <Link to="/setup" className="quick-tile">
                <span className="quick-tile-icon">⚙</span>
                <span>Add Branch</span>
              </Link>
              <Link to="/setup" className="quick-tile">
                <span className="quick-tile-icon">≡</span>
                <span>Course Fees</span>
              </Link>
              <a href={swaggerUrl} target="_blank" rel="noreferrer" className="quick-tile">
                <span className="quick-tile-icon">{`{}`}</span>
                <span>Swagger API</span>
              </a>
            </div>
          </section>

          <HealthStatusBanner />
        </aside>
      </div>
    </div>
  );
}
