import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ErrorAlert } from '../components/ErrorAlert';
import { LoadingState } from '../components/LoadingState';
import { useBranchContext } from '../features/branches/BranchContext';
import { getDailyCollection } from '../features/collections/collectionsApi';
import type { DailyCollectionReport } from '../features/collections/types';
import { formatTaka } from '../utils/currency';
import { formatDhakaDateTime, getTodayDhakaDate } from '../utils/dhakaTime';

export function DailyCollectionPage() {
  const {
    branches,
    activeBranchId,
    loading: branchesLoading,
    error: branchesError,
  } = useBranchContext();
  const [branchId, setBranchId] = useState('');
  const [date, setDate] = useState(() => getTodayDhakaDate());
  const [report, setReport] = useState<DailyCollectionReport | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!branchId && activeBranchId) {
      setBranchId(activeBranchId);
    } else if (!branchId && branches.length > 0) {
      setBranchId(branches[0].id);
    }
  }, [activeBranchId, branches, branchId]);

  const loadReport = useCallback(async (targetBranchId: string, targetDate: string) => {
    if (!targetBranchId || !targetDate) {
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const data = await getDailyCollection(targetBranchId, targetDate);
      setReport(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load daily collection report.');
      setReport(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (branchId && date) {
      void loadReport(branchId, date);
    }
  }, [branchId, date, loadReport]);

  return (
    <div className="page-stack">
      <section className="card">
        <div className="card-header">
          <div>
            <h2>Daily Collection (দৈনিক Collection)</h2>
            <p className="muted">
              Cash reconciliation by branch and Bangladesh Standard Time (Asia/Dhaka, UTC+6)
              business date. Reversals count on reversal date in the original payment&apos;s branch.
            </p>
          </div>
          <button
            type="button"
            className="btn-secondary"
            onClick={() => void loadReport(branchId, date)}
            disabled={loading || !branchId}
          >
            Refresh Report
          </button>
        </div>

        <ErrorAlert message={branchesError} />

        {!branchesLoading && branches.length === 0 ? (
          <div className="empty-state">
            No branches available yet. Create a branch on the Setup (Admin) screen first.
          </div>
        ) : (
          <div className="form-grid">
            <div className="form-field">
              <label htmlFor="collection-branch">Branch *</label>
              <select
                id="collection-branch"
                value={branchId}
                onChange={(e) => setBranchId(e.target.value)}
                disabled={branchesLoading || branches.length === 0}
              >
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    [{b.code}] {b.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="form-field">
              <label htmlFor="collection-date">Business Date (Asia/Dhaka) *</label>
              <input
                id="collection-date"
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
              />
            </div>
          </div>
        )}
      </section>

      {loading && <LoadingState message="Loading daily collection report..." />}
      <ErrorAlert message={error} onRetry={() => void loadReport(branchId, date)} />

      {report && !loading && (
        <>
          <section className="card" aria-label="Collection Summary">
            <h3>
              [{report.branchCode}] {report.branchName} — {report.date} ({report.timezone})
            </h3>

            <div className="summary-grid">
              <div className="summary-tile">
                <span className="muted">Gross Payments ({report.paymentCount})</span>
                <strong>{formatTaka(report.grossCollection)}</strong>
              </div>
              <div className="summary-tile">
                <span className="muted">Reversals ({report.reversalCount})</span>
                <strong className="text-due">{formatTaka(report.totalReversal)}</strong>
              </div>
              <div className="summary-tile summary-due">
                <span className="muted">Net Collection</span>
                <strong>{formatTaka(report.netCollection)}</strong>
              </div>
            </div>
          </section>

          <section className="card" aria-label="Collected Payments">
            <h3>Payments Collected on {report.date} (BDT)</h3>
            {report.payments.length === 0 ? (
              <div className="empty-state">No payments collected on this business date.</div>
            ) : (
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Receipt No</th>
                      <th>Student</th>
                      <th>Mobile</th>
                      <th>Amount</th>
                      <th>Received At (BDT)</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {report.payments.map((p) => (
                      <tr key={p.paymentId}>
                        <td>
                          <code>{p.receiptNumber}</code>
                        </td>
                        <td>
                          <Link to={`/students/${p.studentId}`}>{p.studentName}</Link>
                        </td>
                        <td>{p.studentMobile}</td>
                        <td>{formatTaka(p.amount)}</td>
                        <td>{formatDhakaDateTime(p.receivedAt)}</td>
                        <td>
                          <span className={p.isReversed ? 'badge-reversed' : 'badge-paid'}>
                            {p.isReversed ? 'Reversed' : 'Paid'}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section className="card" aria-label="Reversals Processed">
            <h3>
              Reversals Processed on {report.date} (Original Branch: {report.branchName})
            </h3>
            {report.reversals.length === 0 ? (
              <div className="empty-state">No reversals processed on this business date.</div>
            ) : (
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Original Receipt</th>
                      <th>Student</th>
                      <th>Amount</th>
                      <th>Original Payment (BDT)</th>
                      <th>Reversed At (BDT)</th>
                      <th>Reason</th>
                    </tr>
                  </thead>
                  <tbody>
                    {report.reversals.map((r) => (
                      <tr key={r.reversalId}>
                        <td>
                          <code>{r.receiptNumber}</code>
                        </td>
                        <td>
                          <Link to={`/students/${r.studentId}`}>{r.studentName}</Link>
                        </td>
                        <td>{formatTaka(r.amount)}</td>
                        <td>{formatDhakaDateTime(r.originalReceivedAt)}</td>
                        <td>{formatDhakaDateTime(r.reversedAt)}</td>
                        <td>{r.reason}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
