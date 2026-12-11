import { useCallback, useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { ErrorAlert } from '../components/ErrorAlert';
import { LoadingState } from '../components/LoadingState';
import { PaymentForm } from '../features/payments/PaymentForm';
import { PaymentReceiptCard } from '../features/payments/PaymentReceiptCard';
import { ReversalModal } from '../features/payments/ReversalModal';
import { getStudentDetails } from '../features/payments/paymentsApi';
import type {
  PaymentReceipt,
  PaymentReversalResult,
  StudentDetails,
  StudentPaymentItem,
} from '../features/payments/types';
import { formatTaka } from '../utils/currency';
import { formatDhakaDateTime } from '../utils/dhakaTime';

export function StudentDetailsPage() {
  const { studentId } = useParams<{ studentId: string }>();
  const [student, setStudent] = useState<StudentDetails | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [latestReceipt, setLatestReceipt] = useState<PaymentReceipt | null>(null);
  const [reversalTarget, setReversalTarget] = useState<StudentPaymentItem | null>(null);
  const [reversalBanner, setReversalBanner] = useState<string | null>(null);

  const loadStudent = useCallback(async () => {
    if (!studentId) {
      setError('Student ID is missing.');
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const details = await getStudentDetails(studentId);
      setStudent(details);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load student ledger.');
    } finally {
      setLoading(false);
    }
  }, [studentId]);

  useEffect(() => {
    void loadStudent();
  }, [loadStudent]);

  async function handlePaymentRecorded(receipt: PaymentReceipt) {
    setLatestReceipt(receipt);
    setReversalBanner(null);
    await loadStudent();
  }

  async function handlePaymentReversed(result: PaymentReversalResult) {
    setReversalTarget(null);
    setReversalBanner(
      `Payment ${result.receiptNumber} (${formatTaka(result.amount)}) reversed. Updated due: ${formatTaka(result.studentDueAfterReversal)}.`,
    );
    await loadStudent();
  }

  const reversedPayments = student?.payments.filter((p) => p.isReversed && p.reversal) ?? [];

  return (
    <div className="page-stack">
      <section className="card">
        <div className="card-header">
          <div>
            <h2>Student Details</h2>
            <p className="muted">
              Complete fee breakdown, due ledger, payment collection, and reversal audit.
            </p>
          </div>
          <button
            type="button"
            className="btn-secondary"
            onClick={() => void loadStudent()}
            disabled={loading}
          >
            Refresh Ledger
          </button>
        </div>

        {loading && <LoadingState message="Loading student ledger..." />}
        <ErrorAlert message={error} onRetry={() => void loadStudent()} />
      </section>

      {student && (
        <>
          <section className="card" aria-label="Student Summary">
            <h3>{student.name}</h3>
            <p className="muted">
              Mobile: <strong>{student.mobile}</strong> · Program:{' '}
              <strong>{student.programName}</strong> · Admission Branch:{' '}
              <strong>{student.branchName}</strong> · Admitted:{' '}
              {formatDhakaDateTime(student.admittedAt)}
            </p>

            <div className="summary-grid">
              <div className="summary-tile">
                <span className="muted">Total Fee</span>
                <strong>{formatTaka(student.totalFee)}</strong>
              </div>
              <div className="summary-tile">
                <span className="muted">Discount ({student.discountPercent}%)</span>
                <strong>{formatTaka(student.totalDiscount)}</strong>
              </div>
              <div className="summary-tile">
                <span className="muted">Total Payable</span>
                <strong>{formatTaka(student.totalPayable)}</strong>
              </div>
              <div className="summary-tile">
                <span className="muted">Total Paid (Valid)</span>
                <strong>{formatTaka(student.totalPaid)}</strong>
              </div>
              <div className="summary-tile summary-due">
                <span className="muted">Due</span>
                <strong>{formatTaka(student.due)}</strong>
              </div>
            </div>

            <h4>Course-wise Fee Breakdown</h4>
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Course</th>
                    <th>Fee</th>
                    <th>Discount</th>
                    <th>Payable</th>
                  </tr>
                </thead>
                <tbody>
                  {student.courses.map((c) => (
                    <tr key={c.courseId}>
                      <td>{c.courseName}</td>
                      <td>{formatTaka(c.fee)}</td>
                      <td>{formatTaka(c.discount)}</td>
                      <td>{formatTaka(c.payable)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <PaymentForm
            studentId={student.id}
            due={student.due}
            onPaymentRecorded={handlePaymentRecorded}
          />

          {latestReceipt && <PaymentReceiptCard receipt={latestReceipt} />}

          {reversalBanner && (
            <div role="status" className="alert-success">
              {reversalBanner}
            </div>
          )}

          <section className="card" aria-label="Payment History">
            <h3>Payment History</h3>
            <p className="muted">
              Payments are immutable audit records. Mistaken payments cannot be deleted and must be
              reversed.
            </p>
            {student.payments.length === 0 ? (
              <div className="empty-state">No payments recorded yet for this student.</div>
            ) : (
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Receipt No</th>
                      <th>Branch</th>
                      <th>Amount</th>
                      <th>Received At (BDT)</th>
                      <th>Status</th>
                      <th>Action / Reversal Audit</th>
                    </tr>
                  </thead>
                  <tbody>
                    {student.payments.map((payment) => (
                      <tr key={payment.id}>
                        <td>
                          <code>{payment.receiptNumber}</code>
                        </td>
                        <td>
                          [{payment.branchCode}] {payment.branchName}
                        </td>
                        <td>{formatTaka(payment.amount)}</td>
                        <td>{formatDhakaDateTime(payment.receivedAt)}</td>
                        <td>
                          <span className={payment.isReversed ? 'badge-reversed' : 'badge-paid'}>
                            {payment.isReversed ? 'Reversed' : 'Paid'}
                          </span>
                        </td>
                        <td>
                          {payment.isReversed && payment.reversal ? (
                            <div className="audit-inline">
                              <div>
                                <strong>Reversed:</strong>{' '}
                                {formatDhakaDateTime(payment.reversal.reversedAt)}
                              </div>
                              <div className="muted">Reason: {payment.reversal.reason}</div>
                            </div>
                          ) : (
                            <button
                              type="button"
                              className="btn-danger-outline"
                              onClick={() => setReversalTarget(payment)}
                            >
                              Reverse
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {reversedPayments.length > 0 && (
            <section className="card" aria-label="Reversal Audit Trail">
              <h3>Reversal Audit Records</h3>
              <p className="muted">
                Separate immutable reversal entries preserving original payment receipt numbers and
                branch attribution.
              </p>
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Original Receipt</th>
                      <th>Original Branch</th>
                      <th>Reversed Amount</th>
                      <th>Reversed At (BDT)</th>
                      <th>Reversal Reason</th>
                    </tr>
                  </thead>
                  <tbody>
                    {reversedPayments.map((payment) => (
                      <tr key={payment.reversal!.id}>
                        <td>
                          <code>{payment.receiptNumber}</code>
                        </td>
                        <td>
                          [{payment.branchCode}] {payment.branchName}
                        </td>
                        <td>{formatTaka(payment.amount)}</td>
                        <td>{formatDhakaDateTime(payment.reversal!.reversedAt)}</td>
                        <td>{payment.reversal!.reason}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {reversalTarget && (
            <ReversalModal
              payment={reversalTarget}
              onClose={() => setReversalTarget(null)}
              onReversed={handlePaymentReversed}
            />
          )}
        </>
      )}
    </div>
  );
}
