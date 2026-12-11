import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowRight,
  BarChart3,
  BookOpen,
  Building2,
  CheckCircle2,
  Clock,
  CreditCard,
  ExternalLink,
  Receipt,
  UserPlus,
  Users,
  Wallet,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ErrorAlert } from '../components/ErrorAlert';
import { HealthStatusBanner } from '../components/HealthStatusBanner';
import { Badge } from '../components/ui/badge';
import { Button } from '../components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../components/ui/card';
import { Skeleton, TableSkeleton } from '../components/ui/skeleton';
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
import { getPrograms } from '../features/programs/programsApi';
import { getStudents } from '../features/students/studentsApi';
import { formatTaka } from '../utils/currency';
import { formatDhakaDateTime, getTodayDhakaDate } from '../utils/dhakaTime';
import { getApiBaseUrl } from '../utils/env';

type ChartGrouping = 'program' | 'branch';

export function OverviewPage() {
  const { branches, activeBranch, activeBranchId } = useBranchContext();
  const [chartGrouping, setChartGrouping] = useState<ChartGrouping>('program');
  const todayDhaka = getTodayDhakaDate();
  const swaggerUrl = `${getApiBaseUrl()}/swagger`;

  const studentsQuery = useQuery({
    queryKey: ['students', 'dashboard'],
    queryFn: () => getStudents(),
  });

  const programsQuery = useQuery({
    queryKey: ['programs', 'dashboard'],
    queryFn: () => getPrograms(),
  });

  const collectionQuery = useQuery({
    queryKey: ['collections', activeBranchId, todayDhaka, 'dashboard'],
    queryFn: () => getDailyCollection(activeBranchId, todayDhaka),
    enabled: Boolean(activeBranchId),
  });

  const students = useMemo(() => studentsQuery.data ?? [], [studentsQuery.data]);
  const programs = useMemo(() => programsQuery.data ?? [], [programsQuery.data]);
  const todayReport = collectionQuery.data ?? null;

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
      todayPaymentCount: todayReport?.paymentCount ?? 0,
      todayNet: todayReport?.netCollection ?? 0,
      todayGross: todayReport?.grossCollection ?? 0,
      todayReversal: todayReport?.totalReversal ?? 0,
    };
  }, [students, todayReport]);

  const chartData = useMemo(() => {
    const grouped = new Map<string, { name: string; Payable: number; Collected: number }>();

    for (const s of students) {
      const key = chartGrouping === 'program' ? s.programName : s.branchName;
      const entry = grouped.get(key) ?? { name: key, Payable: 0, Collected: 0 };
      entry.Payable += s.totalPayable;
      entry.Collected += s.totalPaid;
      grouped.set(key, entry);
    }

    return Array.from(grouped.values()).slice(0, 8);
  }, [students, chartGrouping]);

  const recentPayments = useMemo(() => {
    if (!todayReport) return [];
    return [...todayReport.payments]
      .sort((a, b) => b.receivedAt.localeCompare(a.receivedAt))
      .slice(0, 6);
  }, [todayReport]);

  const recentAdmissions = useMemo(() => {
    return [...students].sort((a, b) => b.admittedAt.localeCompare(a.admittedAt)).slice(0, 5);
  }, [students]);

  const firstError =
    (studentsQuery.error instanceof Error ? studentsQuery.error.message : null) ??
    (programsQuery.error instanceof Error ? programsQuery.error.message : null) ??
    (collectionQuery.error instanceof Error ? collectionQuery.error.message : null);

  return (
    <div className="space-y-6">
      <ErrorAlert
        message={firstError}
        onRetry={() => {
          void studentsQuery.refetch();
          void programsQuery.refetch();
          if (activeBranchId) void collectionQuery.refetch();
        }}
      />

      {/* Top KPI Cards */}
      <section
        className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4"
        aria-label="Financial Summary KPIs"
      >
        <Card className="p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Total Students
            </span>
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
              <Users className="h-5 w-5" aria-hidden="true" />
            </div>
          </div>
          {studentsQuery.isLoading ? (
            <Skeleton className="mt-3 h-8 w-24" />
          ) : (
            <div className="mt-2 text-2xl font-bold text-slate-900">{students.length}</div>
          )}
          <p className="mt-1 text-xs text-slate-500">
            Across {programs.length} active programs · {branches.length} branches
          </p>
        </Card>

        <Card className="p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Total Collection
            </span>
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
              <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
            </div>
          </div>
          {studentsQuery.isLoading ? (
            <Skeleton className="mt-3 h-8 w-32" />
          ) : (
            <div className="mt-2 text-2xl font-bold text-emerald-700">
              {formatTaka(totals.collected)}
            </div>
          )}
          <p className="mt-1 text-xs text-slate-500">
            Out of {formatTaka(totals.receivable)} total payable
          </p>
        </Card>

        <Card className="p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Total Due
            </span>
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
              <Clock className="h-5 w-5" aria-hidden="true" />
            </div>
          </div>
          {studentsQuery.isLoading ? (
            <Skeleton className="mt-3 h-8 w-28" />
          ) : (
            <div className="mt-2 text-2xl font-bold text-amber-700">{formatTaka(totals.due)}</div>
          )}
          <p className="mt-1 text-xs text-slate-500">Remaining valid student ledger balance</p>
        </Card>

        <Card className="p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Today&apos;s Payment Count
            </span>
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
              <Receipt className="h-5 w-5" aria-hidden="true" />
            </div>
          </div>
          {collectionQuery.isLoading ? (
            <Skeleton className="mt-3 h-8 w-20" />
          ) : (
            <div className="mt-2 text-2xl font-bold text-slate-900">{totals.todayPaymentCount}</div>
          )}
          <p className="mt-1 text-xs text-slate-500">
            Net today ({todayDhaka}): {formatTaka(totals.todayNet)}
          </p>
        </Card>
      </section>

      {/* Main 2-Column Enterprise Grid */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Primary Left Column */}
        <div className="space-y-6 lg:col-span-8">
          {/* Recharts Analytics Card */}
          <Card aria-label="Collection Analytics">
            <CardHeader className="flex-col justify-between gap-3 sm:flex-row sm:items-center">
              <div>
                <CardTitle>Collection Analytics</CardTitle>
                <CardDescription>
                  Derived from live student payable vs valid non-reversed paid totals.
                </CardDescription>
              </div>
              <div className="flex items-center gap-2">
                <select
                  aria-label="Analytics grouping"
                  value={chartGrouping}
                  onChange={(e) => setChartGrouping(e.target.value as ChartGrouping)}
                  className="h-8 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 focus:border-blue-500 focus:outline-none"
                >
                  <option value="program">By Program</option>
                  <option value="branch">By Branch</option>
                </select>
              </div>
            </CardHeader>
            <CardContent>
              {studentsQuery.isLoading ? (
                <Skeleton className="h-64 w-full" />
              ) : chartData.length === 0 ? (
                <div className="flex h-56 flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-4 text-center text-sm text-slate-500">
                  <BarChart3 className="mb-2 h-8 w-8 text-slate-400" aria-hidden="true" />
                  <p>No admitted student fee records available yet.</p>
                  <Link
                    to="/admission"
                    className="mt-2 font-semibold text-blue-600 hover:underline"
                  >
                    Admit a student to generate live analytics
                  </Link>
                </div>
              ) : (
                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={chartData} margin={{ top: 8, right: 12, left: 0, bottom: 4 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                      <XAxis
                        dataKey="name"
                        tick={{ fontSize: 12, fill: '#64748B' }}
                        axisLine={{ stroke: '#E2E8F0' }}
                        tickLine={false}
                      />
                      <YAxis
                        tick={{ fontSize: 12, fill: '#64748B' }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <Tooltip
                        formatter={(value: number) => formatTaka(value)}
                        contentStyle={{
                          borderRadius: '10px',
                          borderColor: '#E2E8F0',
                          fontSize: '12px',
                        }}
                      />
                      <Legend wrapperStyle={{ fontSize: '12px' }} />
                      <Bar dataKey="Payable" fill="#0F1E4A" radius={[6, 6, 0, 0]} maxBarSize={32} />
                      <Bar
                        dataKey="Collected"
                        fill="#16A34A"
                        radius={[6, 6, 0, 0]}
                        maxBarSize={32}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Recent Payments Table */}
          <Card aria-label="Recent Payments">
            <CardHeader className="flex-col justify-between gap-3 sm:flex-row sm:items-center">
              <div>
                <CardTitle>Recent Payments</CardTitle>
                <CardDescription>
                  Today ({todayDhaka}, Asia/Dhaka) at{' '}
                  {activeBranch ? `[${activeBranch.code}] ${activeBranch.name}` : 'Selected Branch'}
                </CardDescription>
              </div>
              <Link to="/collections">
                <Button variant="secondary" size="sm">
                  Full Daily Report
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Button>
              </Link>
            </CardHeader>
            <CardContent className="p-0">
              {collectionQuery.isLoading ? (
                <div className="p-5">
                  <TableSkeleton rows={4} columns={5} />
                </div>
              ) : recentPayments.length === 0 ? (
                <div className="m-5 rounded-xl border border-dashed border-slate-200 bg-slate-50 px-4 py-8 text-center text-sm text-slate-500">
                  No payments recorded today at this branch yet.{' '}
                  <Link to="/students" className="font-semibold text-blue-600 hover:underline">
                    Select a student to collect fees
                  </Link>
                  .
                </div>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Receipt</TableHead>
                      <TableHead>Student</TableHead>
                      <TableHead>Received At (BDT)</TableHead>
                      <TableHead>Amount</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead className="text-right">Action</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {recentPayments.map((p) => (
                      <TableRow key={p.paymentId}>
                        <TableCell>
                          <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs font-semibold text-slate-800">
                            {p.receiptNumber}
                          </code>
                        </TableCell>
                        <TableCell className="font-medium text-slate-900">
                          {p.studentName}
                        </TableCell>
                        <TableCell className="text-xs text-slate-500">
                          {formatDhakaDateTime(p.receivedAt)}
                        </TableCell>
                        <TableCell className="font-semibold text-slate-900">
                          {formatTaka(p.amount)}
                        </TableCell>
                        <TableCell>
                          {p.isReversed ? (
                            <Badge variant="destructive">Reversed</Badge>
                          ) : (
                            <Badge variant="success">Collected</Badge>
                          )}
                        </TableCell>
                        <TableCell className="text-right">
                          <Link to={`/students/${p.studentId}`}>
                            <Button variant="ghost" size="sm">
                              Ledger
                            </Button>
                          </Link>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>

          {/* Recent Admission Activity */}
          <Card aria-label="Recent Admission Activity">
            <CardHeader className="flex-col justify-between gap-3 sm:flex-row sm:items-center">
              <div>
                <CardTitle>Recent Admission Activity</CardTitle>
                <CardDescription>
                  Latest enrolled students and their authoritative fee snapshots.
                </CardDescription>
              </div>
              <Link to="/students">
                <Button variant="secondary" size="sm">
                  View All Students
                </Button>
              </Link>
            </CardHeader>
            <CardContent className="p-0">
              {studentsQuery.isLoading ? (
                <div className="p-5">
                  <TableSkeleton rows={4} columns={5} />
                </div>
              ) : recentAdmissions.length === 0 ? (
                <div className="m-5 rounded-xl border border-dashed border-slate-200 bg-slate-50 px-4 py-8 text-center text-sm text-slate-500">
                  No student admissions found yet.
                </div>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Student</TableHead>
                      <TableHead>Program</TableHead>
                      <TableHead>Payable</TableHead>
                      <TableHead>Due</TableHead>
                      <TableHead>Admitted (BDT)</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {recentAdmissions.map((student) => (
                      <TableRow key={student.id}>
                        <TableCell>
                          <Link
                            to={`/students/${student.id}`}
                            className="font-semibold text-blue-600 hover:underline"
                          >
                            {student.name}
                          </Link>
                        </TableCell>
                        <TableCell>{student.programName}</TableCell>
                        <TableCell>{formatTaka(student.totalPayable)}</TableCell>
                        <TableCell>
                          {student.due === 0 ? (
                            <Badge variant="success">Paid</Badge>
                          ) : student.totalPaid > 0 ? (
                            <Badge variant="warning">{formatTaka(student.due)}</Badge>
                          ) : (
                            <Badge variant="destructive">{formatTaka(student.due)}</Badge>
                          )}
                        </TableCell>
                        <TableCell className="text-xs text-slate-500">
                          {formatDhakaDateTime(student.admittedAt)}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Right Rail Column */}
        <aside className="space-y-6 lg:col-span-4">
          {/* Selected Branch Card */}
          <Card aria-label="Selected Branch Information">
            <CardHeader>
              <div className="flex items-center justify-between">
                <CardTitle className="text-sm">Selected Cashier Branch</CardTitle>
                <Badge variant={activeBranch ? 'default' : 'warning'}>
                  {activeBranch ? `Code ${activeBranch.code}` : 'Unset'}
                </Badge>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="rounded-2xl bg-gradient-to-br from-[#0F1E4A] via-[#1D4ED8] to-[#0D9488] p-5 text-white shadow-lg">
                <div className="flex items-center justify-between text-xs text-blue-100">
                  <span>Today&apos;s Net Collection</span>
                  <CreditCard className="h-4 w-4 opacity-90" aria-hidden="true" />
                </div>
                <div className="mt-2 text-2xl font-bold tracking-tight">
                  {formatTaka(totals.todayNet)}
                </div>
                <div className="mt-1 text-xs text-blue-100">
                  Gross {formatTaka(totals.todayGross)} · Reversals{' '}
                  {formatTaka(totals.todayReversal)}
                </div>
                <div className="mt-5 flex items-center justify-between border-t border-white/20 pt-3 font-mono text-xs">
                  <span>{activeBranch ? `${activeBranch.code}XXXXXXX` : '000XXXXXXX'}</span>
                  <span className="font-sans font-semibold">
                    {activeBranch ? activeBranch.name : 'Create Branch'}
                  </span>
                </div>
              </div>

              <Link to="/setup?tab=branches" className="block">
                <Button variant="secondary" className="w-full">
                  <Building2 className="h-4 w-4" aria-hidden="true" />
                  Manage Branches
                </Button>
              </Link>
            </CardContent>
          </Card>

          {/* Quick Actions */}
          <Card aria-label="Quick Actions">
            <CardHeader>
              <CardTitle className="text-sm">Quick Actions</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-2">
                <Link
                  to="/admission"
                  className="flex flex-col items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-center text-xs font-semibold text-slate-700 transition-colors hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700"
                >
                  <UserPlus className="h-4 w-4 text-blue-600" aria-hidden="true" />
                  <span>Admit Student</span>
                </Link>
                <Link
                  to="/students"
                  className="flex flex-col items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-center text-xs font-semibold text-slate-700 transition-colors hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700"
                >
                  <Wallet className="h-4 w-4 text-emerald-600" aria-hidden="true" />
                  <span>Take Payment</span>
                </Link>
                <Link
                  to="/collections"
                  className="flex flex-col items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-center text-xs font-semibold text-slate-700 transition-colors hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700"
                >
                  <BarChart3 className="h-4 w-4 text-indigo-600" aria-hidden="true" />
                  <span>Daily Collection</span>
                </Link>
                <Link
                  to="/setup?tab=branches"
                  className="flex flex-col items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-center text-xs font-semibold text-slate-700 transition-colors hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700"
                >
                  <Building2 className="h-4 w-4 text-amber-600" aria-hidden="true" />
                  <span>Branches</span>
                </Link>
                <Link
                  to="/setup?tab=programs"
                  className="flex flex-col items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-center text-xs font-semibold text-slate-700 transition-colors hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700"
                >
                  <BookOpen className="h-4 w-4 text-blue-600" aria-hidden="true" />
                  <span>Course Fees</span>
                </Link>
                <a
                  href={swaggerUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="flex flex-col items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-center text-xs font-semibold text-slate-700 transition-colors hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700"
                >
                  <ExternalLink className="h-4 w-4 text-slate-600" aria-hidden="true" />
                  <span>Swagger API</span>
                </a>
              </div>
            </CardContent>
          </Card>

          <HealthStatusBanner />
        </aside>
      </div>
    </div>
  );
}
