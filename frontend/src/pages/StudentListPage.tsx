import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, ChevronLeft, ChevronRight, RotateCcw, Search, UserPlus } from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import { ErrorAlert } from '../components/ErrorAlert';
import { Badge } from '../components/ui/badge';
import { Button } from '../components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../components/ui/card';
import { Input } from '../components/ui/input';
import { Select } from '../components/ui/select';
import { TableSkeleton } from '../components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '../components/ui/table';
import { getPrograms } from '../features/programs/programsApi';
import { getStudents } from '../features/students/studentsApi';
import { formatTaka } from '../utils/currency';
import { formatDhakaDateTime } from '../utils/dhakaTime';

const PAGE_SIZE = 10;

export function StudentListPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialQuery = searchParams.get('search') ?? '';
  const [searchInput, setSearchInput] = useState(initialQuery);
  const [activeQuery, setActiveQuery] = useState(initialQuery);
  const [programFilter, setProgramFilter] = useState('all');
  const [page, setPage] = useState(1);

  useEffect(() => {
    const paramQuery = searchParams.get('search') ?? '';
    setSearchInput(paramQuery);
    setActiveQuery(paramQuery);
    setPage(1);
  }, [searchParams]);

  const studentsQuery = useQuery({
    queryKey: ['students', activeQuery],
    queryFn: () => getStudents(activeQuery),
  });

  const programsQuery = useQuery({
    queryKey: ['programs', 'filter'],
    queryFn: () => getPrograms(),
  });

  const students = useMemo(() => studentsQuery.data ?? [], [studentsQuery.data]);
  const loading = studentsQuery.isLoading;
  const error = studentsQuery.error instanceof Error ? studentsQuery.error.message : null;

  const programOptions = useMemo(() => {
    const names = new Set<string>();
    for (const p of programsQuery.data ?? []) {
      names.add(p.name);
    }
    for (const s of students) {
      names.add(s.programName);
    }
    return Array.from(names).sort((a, b) => a.localeCompare(b));
  }, [programsQuery.data, students]);

  const filteredStudents = useMemo(() => {
    if (programFilter === 'all') return students;
    return students.filter((s) => s.programName === programFilter);
  }, [students, programFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredStudents.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paginatedStudents = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filteredStudents.slice(start, start + PAGE_SIZE);
  }, [filteredStudents, safePage]);

  function handleSearchSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = searchInput.trim();
    setActiveQuery(trimmed);
    setPage(1);
    setSearchParams(trimmed ? { search: trimmed } : {});
  }

  function handleClear() {
    setSearchInput('');
    setActiveQuery('');
    setProgramFilter('all');
    setPage(1);
    setSearchParams({});
  }

  const hasActiveFilters = Boolean(activeQuery) || programFilter !== 'all';

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader className="flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <CardTitle className="text-lg">Student List (Student তালিকা)</CardTitle>
            <CardDescription>
              View admitted students, programs, total payable, valid paid total, and current due.
            </CardDescription>
          </div>
          <Link to="/admission">
            <Button>
              <UserPlus className="h-4 w-4" aria-hidden="true" />+ Admit Student
            </Button>
          </Link>
        </CardHeader>

        <CardContent>
          <form
            onSubmit={handleSearchSubmit}
            role="search"
            className="grid gap-3 md:grid-cols-12 md:items-center"
          >
            <div className="relative md:col-span-6">
              <Search
                className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400"
                aria-hidden="true"
              />
              <Input
                type="search"
                aria-label="Search students by name or mobile"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Search by student name or mobile number..."
                className="pl-9"
              />
            </div>

            <div className="md:col-span-3">
              <Select
                aria-label="Filter by program"
                value={programFilter}
                onChange={(e) => {
                  setProgramFilter(e.target.value);
                  setPage(1);
                }}
              >
                <option value="all">All Programs</option>
                {programOptions.map((progName) => (
                  <option key={progName} value={progName}>
                    {progName}
                  </option>
                ))}
              </Select>
            </div>

            <div className="flex flex-wrap gap-2 md:col-span-3 md:justify-end">
              <Button type="submit" disabled={loading}>
                Search
              </Button>
              {hasActiveFilters && (
                <Button type="button" variant="secondary" onClick={handleClear} disabled={loading}>
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  Clear Filters
                </Button>
              )}
            </div>
          </form>
        </CardContent>
      </Card>

      <Card aria-label="Students Table">
        <CardContent className="space-y-4 pt-5">
          {loading && <TableSkeleton rows={6} columns={8} />}
          <ErrorAlert message={error} onRetry={() => void studentsQuery.refetch()} />

          {!loading && !error && filteredStudents.length === 0 && (
            <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 px-6 py-10 text-center text-sm text-slate-500">
              {activeQuery
                ? `No students matched "${activeQuery}".`
                : programFilter !== 'all'
                  ? `No students found for "${programFilter}".`
                  : 'No students have been admitted yet.'}
            </div>
          )}

          {!loading && filteredStudents.length > 0 && (
            <>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Student Name</TableHead>
                    <TableHead>Mobile</TableHead>
                    <TableHead>Program</TableHead>
                    <TableHead>Total Payable</TableHead>
                    <TableHead>Total Paid</TableHead>
                    <TableHead>Due</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Admitted (BDT)</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {paginatedStudents.map((student) => (
                    <TableRow key={student.id}>
                      <TableCell className="font-semibold text-slate-900">{student.name}</TableCell>
                      <TableCell>{student.mobile}</TableCell>
                      <TableCell>{student.programName}</TableCell>
                      <TableCell>{formatTaka(student.totalPayable)}</TableCell>
                      <TableCell className="text-emerald-700">
                        {formatTaka(student.totalPaid)}
                      </TableCell>
                      <TableCell>
                        <strong className={student.due > 0 ? 'text-due' : 'text-cleared'}>
                          {formatTaka(student.due)}
                        </strong>
                      </TableCell>
                      <TableCell>
                        {student.due === 0 ? (
                          <Badge variant="success">Paid</Badge>
                        ) : student.totalPaid > 0 ? (
                          <Badge variant="warning">Partial</Badge>
                        ) : (
                          <Badge variant="destructive">Due</Badge>
                        )}
                      </TableCell>
                      <TableCell className="text-xs text-slate-500">
                        {formatDhakaDateTime(student.admittedAt)}
                      </TableCell>
                      <TableCell className="text-right">
                        <Link to={`/students/${student.id}`}>
                          <Button variant="secondary" size="sm">
                            Details / Pay
                            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                          </Button>
                        </Link>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3 text-xs text-slate-500">
                <span>
                  Showing {(safePage - 1) * PAGE_SIZE + 1}–
                  {Math.min(safePage * PAGE_SIZE, filteredStudents.length)} of{' '}
                  {filteredStudents.length} students
                </span>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    disabled={safePage <= 1}
                  >
                    <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                    Previous
                  </Button>
                  <span className="font-medium text-slate-700">
                    Page {safePage} of {totalPages}
                  </span>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    disabled={safePage >= totalPages}
                  >
                    Next
                    <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Button>
                </div>
              </div>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
