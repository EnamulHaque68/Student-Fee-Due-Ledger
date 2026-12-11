import { useCallback, useEffect, useState } from 'react';
import { Calendar, CheckCircle2, RefreshCw, RotateCcw, Wallet } from 'lucide-react';
import { Link } from 'react-router-dom';
import { ErrorAlert } from '../components/ErrorAlert';
import { LoadingState } from '../components/LoadingState';
import { Badge } from '../components/ui/badge';
import { Button } from '../components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../components/ui/card';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { Select } from '../components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '../components/ui/table';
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
    <div className="space-y-6">
      <Card>
        <CardHeader className="flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div>
            <CardTitle className="flex items-center gap-2 text-lg">
              <Calendar className="h-5 w-5 text-blue-600" aria-hidden="true" />
              Daily Collection (দৈনিক Collection)
            </CardTitle>
            <CardDescription>
              Cash reconciliation by branch and Bangladesh Standard Time (Asia/Dhaka, UTC+6)
              business date. Reversals count on reversal date in the original payment&apos;s branch.
            </CardDescription>
          </div>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => void loadReport(branchId, date)}
            disabled={loading || !branchId}
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            Refresh Report
          </Button>
        </CardHeader>

        <CardContent className="space-y-4">
          <ErrorAlert message={branchesError} />

          {!branchesLoading && branches.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 px-6 py-8 text-center text-sm text-slate-500">
              No branches available yet. Create a branch on the Setup Management screen first.
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="collection-branch">Branch *</Label>
                <Select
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
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="collection-date">Business Date (Asia/Dhaka) *</Label>
                <Input
                  id="collection-date"
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                />
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {loading && <LoadingState message="Loading daily collection report..." />}
      <ErrorAlert message={error} onRetry={() => void loadReport(branchId, date)} />

      {report && !loading && (
        <>
          <section aria-label="Collection Summary">
            <Card>
              <CardHeader>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <CardTitle>
                    [{report.branchCode}] {report.branchName} — {report.date} ({report.timezone})
                  </CardTitle>
                  <Badge variant="default">Asia/Dhaka Business Day</Badge>
                </div>
              </CardHeader>
              <CardContent className="grid gap-4 pt-5 sm:grid-cols-3">
                <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4">
                  <div className="flex items-center justify-between text-xs font-semibold text-emerald-700">
                    <span>Gross Payments ({report.paymentCount})</span>
                    <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                  </div>
                  <div className="mt-1.5 text-2xl font-bold text-emerald-900">
                    {formatTaka(report.grossCollection)}
                  </div>
                </div>

                <div className="rounded-xl border border-red-200 bg-red-50/70 p-4">
                  <div className="flex items-center justify-between text-xs font-semibold text-red-700">
                    <span>Reversals ({report.reversalCount})</span>
                    <RotateCcw className="h-4 w-4" aria-hidden="true" />
                  </div>
                  <div className="mt-1.5 text-2xl font-bold text-red-800">
                    {formatTaka(report.totalReversal)}
                  </div>
                </div>

                <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-4">
                  <div className="flex items-center justify-between text-xs font-semibold text-blue-700">
                    <span>Net Collection</span>
                    <Wallet className="h-4 w-4" aria-hidden="true" />
                  </div>
                  <div className="mt-1.5 text-2xl font-bold text-blue-950">
                    {formatTaka(report.netCollection)}
                  </div>
                </div>
              </CardContent>
            </Card>
          </section>

          <section aria-label="Collected Payments">
            <Card>
              <CardHeader>
                <CardTitle>Payments Collected on {report.date} (BDT)</CardTitle>
                <CardDescription>
                  Payments counted by receivedAt business date at [{report.branchCode}]{' '}
                  {report.branchName}.
                </CardDescription>
              </CardHeader>
              <CardContent>
                {report.payments.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 px-6 py-8 text-center text-sm text-slate-500">
                    No payments collected on this business date.
                  </div>
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Receipt No</TableHead>
                        <TableHead>Student</TableHead>
                        <TableHead>Mobile</TableHead>
                        <TableHead>Payment Amount</TableHead>
                        <TableHead>Payment Received At (BDT)</TableHead>
                        <TableHead>Status</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {report.payments.map((p) => (
                        <TableRow key={p.paymentId}>
                          <TableCell>
                            <code className="rounded bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-800">
                              {p.receiptNumber}
                            </code>
                          </TableCell>
                          <TableCell>
                            <Link
                              to={`/students/${p.studentId}`}
                              className="font-semibold text-blue-600 hover:underline"
                            >
                              {p.studentName}
                            </Link>
                          </TableCell>
                          <TableCell>{p.studentMobile}</TableCell>
                          <TableCell className="font-semibold text-emerald-700">
                            {formatTaka(p.amount)}
                          </TableCell>
                          <TableCell className="text-xs text-slate-500">
                            {formatDhakaDateTime(p.receivedAt)}
                          </TableCell>
                          <TableCell>
                            <span className={p.isReversed ? 'badge-reversed' : 'badge-paid'}>
                              {p.isReversed ? 'Reversed' : 'Paid'}
                            </span>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </CardContent>
            </Card>
          </section>

          <section aria-label="Reversals Processed">
            <Card className="border-red-200/80">
              <CardHeader className="bg-red-50/50">
                <CardTitle className="text-red-900">
                  Reversals Processed on {report.date} (Original Branch: {report.branchName})
                </CardTitle>
                <CardDescription>
                  Separated reversal audit rows attributed by reversedAt business date without
                  altering earlier collection reports.
                </CardDescription>
              </CardHeader>
              <CardContent className="pt-4">
                {report.reversals.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 px-6 py-8 text-center text-sm text-slate-500">
                    No reversals processed on this business date.
                  </div>
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Receipt No</TableHead>
                        <TableHead>Student</TableHead>
                        <TableHead>Reversal Amount</TableHead>
                        <TableHead>Original Payment (BDT)</TableHead>
                        <TableHead>Reversal Date (BDT)</TableHead>
                        <TableHead>Transaction Details / Reason</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {report.reversals.map((r) => (
                        <TableRow key={r.reversalId}>
                          <TableCell>
                            <code className="rounded bg-red-50 px-2 py-0.5 text-xs font-semibold text-red-800">
                              {r.receiptNumber}
                            </code>
                          </TableCell>
                          <TableCell>
                            <Link
                              to={`/students/${r.studentId}`}
                              className="font-semibold text-blue-600 hover:underline"
                            >
                              {r.studentName}
                            </Link>
                          </TableCell>
                          <TableCell className="font-semibold text-red-700">
                            -{formatTaka(r.amount)}
                          </TableCell>
                          <TableCell className="text-xs text-slate-500">
                            {formatDhakaDateTime(r.originalReceivedAt)}
                          </TableCell>
                          <TableCell className="text-xs text-red-700">
                            {formatDhakaDateTime(r.reversedAt)}
                          </TableCell>
                          <TableCell className="text-slate-700">{r.reason}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </CardContent>
            </Card>
          </section>
        </>
      )}
    </div>
  );
}
