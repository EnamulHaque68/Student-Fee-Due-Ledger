import { useCallback, useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { ErrorAlert } from '../components/ErrorAlert';
import { LoadingState } from '../components/LoadingState';
import { PaymentForm } from '../features/payments/PaymentForm';
import { PaymentReceiptCard } from '../features/payments/PaymentReceiptCard';
import { getStudentDetails } from '../features/payments/paymentsApi';
import type { PaymentReceipt, StudentDetails } from '../features/payments/types';
import { formatTaka } from '../utils/currency';
import { formatDhakaDateTime } from '../utils/dhakaTime';

export function StudentDetailsPage() {
  const { studentId } = useParams<{ studentId: string }>();
  const [student, setStudent] = useState<StudentDetails | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [latestReceipt, setLatestReceipt] = useState<PaymentReceipt | null>(null);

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
    await loadStudent();
  }

  return (
    <div className="page-stack">
      <section className="card">
        <div className="card-header">
          <div>
            <h2>Student Details</h2>
            <p className="muted">Complete fee breakdown, due ledger, and payment collection.</p>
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
                <span className="muted">Total Paid</span>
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

          <section className="card" aria-label="Payment History">
            <h3>Payment History</h3>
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
                        <td>{payment.isReversed ? 'Reversed' : 'Paid'}</td>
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
