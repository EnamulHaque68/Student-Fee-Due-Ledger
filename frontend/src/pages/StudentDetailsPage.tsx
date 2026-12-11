import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, RefreshCw, RotateCcw, ShieldAlert } from 'lucide-react';
import { useParams } from 'react-router-dom';
import { ErrorAlert } from '../components/ErrorAlert';
import { LoadingState } from '../components/LoadingState';
import { Badge } from '../components/ui/badge';
import { Button } from '../components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../components/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '../components/ui/table';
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
    <div className="space-y-6">
      <Card>
        <CardHeader className="flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div>
            <CardTitle className="text-lg">Student Details</CardTitle>
            <CardDescription>
              Complete fee breakdown, due ledger, payment collection, and reversal audit.
            </CardDescription>
          </div>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => void loadStudent()}
            disabled={loading}
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            Refresh Ledger
          </Button>
        </CardHeader>

        {(loading || error) && (
          <CardContent className="space-y-3 pt-4">
            {loading && <LoadingState message="Loading student ledger..." />}
            <ErrorAlert message={error} onRetry={() => void loadStudent()} />
          </CardContent>
        )}
      </Card>

      {student && (
        <>
          {/* Section A & B & C: Profile + Financial Overview + Course Breakdown */}
          <section aria-label="Student Summary">
            <Card>
              <CardHeader className="flex-col justify-between gap-3 sm:flex-row sm:items-center">
                <div>
                  <div className="flex flex-wrap items-center gap-2.5">
                    <h3 className="text-xl font-bold text-slate-900">{student.name}</h3>
                    {student.due === 0 ? (
                      <Badge variant="success">Paid</Badge>
                    ) : student.totalPaid > 0 ? (
                      <Badge variant="warning">Partial</Badge>
                    ) : (
                      <Badge variant="destructive">Due</Badge>
                    )}
                  </div>
                  <p className="mt-1 text-sm text-slate-500">
                    Mobile: <strong className="text-slate-800">{student.mobile}</strong> · Program:{' '}
                    <strong className="text-slate-800">{student.programName}</strong> · Admission
                    Branch: <strong className="text-slate-800">{student.branchName}</strong> ·
                    Admitted: {formatDhakaDateTime(student.admittedAt)}
                  </p>
                </div>
              </CardHeader>

              <CardContent className="space-y-6 pt-5">
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
                  <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                    <div className="text-xs font-medium text-slate-500">Total Fee</div>
                    <div className="mt-1 text-lg font-bold text-slate-900">
                      {formatTaka(student.totalFee)}
                    </div>
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                    <div className="text-xs font-medium text-slate-500">
                      Discount ({student.discountPercent}%)
                    </div>
                    <div className="mt-1 text-lg font-bold text-amber-700">
                      {formatTaka(student.totalDiscount)}
                    </div>
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                    <div className="text-xs font-medium text-slate-500">Total Payable</div>
                    <div className="mt-1 text-lg font-bold text-slate-900">
                      {formatTaka(student.totalPayable)}
                    </div>
                  </div>
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-3.5">
                    <div className="text-xs font-medium text-emerald-700">Total Paid (Valid)</div>
                    <div className="mt-1 text-lg font-bold text-emerald-800">
                      {formatTaka(student.totalPaid)}
                    </div>
                  </div>
                  <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-3.5">
                    <div className="text-xs font-medium text-blue-700">Due</div>
                    <div className="mt-1 text-lg font-bold text-blue-900">
                      {formatTaka(student.due)}
                    </div>
                  </div>
                </div>

                <div>
                  <h4 className="mb-3 text-sm font-semibold text-slate-900">
                    Course-wise Fee Breakdown (Immutable Admission Snapshot)
                  </h4>
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Course</TableHead>
                        <TableHead>Fee Snapshot</TableHead>
                        <TableHead>Discount Allocation</TableHead>
                        <TableHead>Payable</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {student.courses.map((c) => (
                        <TableRow key={c.courseId}>
                          <TableCell className="font-semibold text-slate-900">
                            {c.courseName}
                          </TableCell>
                          <TableCell>{formatTaka(c.fee)}</TableCell>
                          <TableCell className="text-amber-700">{formatTaka(c.discount)}</TableCell>
                          <TableCell className="font-semibold text-slate-900">
                            {formatTaka(c.payable)}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              </CardContent>
            </Card>
          </section>

          {/* Section E: Take Payment + Receipt */}
          <PaymentForm
            studentId={student.id}
            due={student.due}
            onPaymentRecorded={handlePaymentRecorded}
          />

          {latestReceipt && (
            <section aria-label="Payment Receipt">
              <PaymentReceiptCard receipt={latestReceipt} />
            </section>
          )}

          {reversalBanner && (
            <div
              role="status"
              className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800"
            >
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
              <span>{reversalBanner}</span>
            </div>
          )}

          {/* Section D: Payment History */}
          <section aria-label="Payment History">
            <Card>
              <CardHeader>
                <CardTitle>Payment History</CardTitle>
                <CardDescription>
                  Payments are immutable audit records. Mistaken payments cannot be deleted and must
                  be reversed.
                </CardDescription>
              </CardHeader>

              <CardContent>
                {student.payments.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 px-6 py-8 text-center text-sm text-slate-500">
                    No payments recorded yet for this student.
                  </div>
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Receipt No</TableHead>
                        <TableHead>Payment Branch</TableHead>
                        <TableHead>Amount</TableHead>
                        <TableHead>Received At (BDT)</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead>Action / Reversal Audit</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {student.payments.map((payment) => (
                        <TableRow key={payment.id}>
                          <TableCell>
                            <code className="rounded bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-800">
                              {payment.receiptNumber}
                            </code>
                          </TableCell>
                          <TableCell>
                            [{payment.branchCode}] {payment.branchName}
                          </TableCell>
                          <TableCell className="font-semibold text-slate-900">
                            {formatTaka(payment.amount)}
                          </TableCell>
                          <TableCell className="text-xs text-slate-500">
                            {formatDhakaDateTime(payment.receivedAt)}
                          </TableCell>
                          <TableCell>
                            <span className={payment.isReversed ? 'badge-reversed' : 'badge-paid'}>
                              {payment.isReversed ? 'Reversed' : 'Paid'}
                            </span>
                          </TableCell>
                          <TableCell>
                            {payment.isReversed && payment.reversal ? (
                              <div className="space-y-0.5 text-xs">
                                <div className="font-semibold text-red-700">
                                  Reversed: {formatDhakaDateTime(payment.reversal.reversedAt)}
                                </div>
                                <div className="text-slate-500">
                                  Reason: {payment.reversal.reason}
                                </div>
                              </div>
                            ) : (
                              <Button
                                type="button"
                                variant="destructiveOutline"
                                size="sm"
                                onClick={() => setReversalTarget(payment)}
                              >
                                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                                Reverse
                              </Button>
                            )}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </CardContent>
            </Card>
          </section>

          {/* Section F: Reversal Audit Records */}
          {reversedPayments.length > 0 && (
            <section aria-label="Reversal Audit Trail">
              <Card className="border-red-200/80">
                <CardHeader className="bg-red-50/50">
                  <CardTitle className="flex items-center gap-2 text-red-900">
                    <ShieldAlert className="h-4 w-4 text-red-600" aria-hidden="true" />
                    Reversal Audit Records
                  </CardTitle>
                  <CardDescription>
                    Separate immutable reversal entries preserving original payment receipt numbers
                    and branch attribution.
                  </CardDescription>
                </CardHeader>
                <CardContent className="pt-4">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Original Receipt</TableHead>
                        <TableHead>Original Branch</TableHead>
                        <TableHead>Reversed Amount</TableHead>
                        <TableHead>Reversed At (BDT)</TableHead>
                        <TableHead>Reversal Reason</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {reversedPayments.map((payment) => (
                        <TableRow key={payment.reversal!.id}>
                          <TableCell>
                            <code className="rounded bg-red-50 px-2 py-0.5 text-xs font-semibold text-red-800">
                              {payment.receiptNumber}
                            </code>
                          </TableCell>
                          <TableCell>
                            [{payment.branchCode}] {payment.branchName}
                          </TableCell>
                          <TableCell className="font-semibold text-red-700">
                            {formatTaka(payment.amount)}
                          </TableCell>
                          <TableCell className="text-xs text-slate-500">
                            {formatDhakaDateTime(payment.reversal!.reversedAt)}
                          </TableCell>
                          <TableCell className="text-slate-700">
                            {payment.reversal!.reason}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </CardContent>
              </Card>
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
