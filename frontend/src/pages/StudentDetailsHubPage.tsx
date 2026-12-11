import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, FileText, Search, UserPlus } from 'lucide-react';
import { Link } from 'react-router-dom';
import { ErrorAlert } from '../components/ErrorAlert';
import { Badge } from '../components/ui/badge';
import { Button } from '../components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../components/ui/card';
import { Input } from '../components/ui/input';
import { TableSkeleton } from '../components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '../components/ui/table';
import { getStudents } from '../features/students/studentsApi';
import { formatTaka } from '../utils/currency';

export function StudentDetailsHubPage() {
  const [search, setSearch] = useState('');

  const {
    data: students = [],
    isLoading,
    error,
    refetch,
  } = useQuery({
    queryKey: ['students', 'hub'],
    queryFn: () => getStudents(),
  });

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return students;
    return students.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        s.mobile.toLowerCase().includes(q) ||
        s.programName.toLowerCase().includes(q),
    );
  }, [students, search]);

  return (
    <div className="space-y-5">
      <Card>
        <CardHeader className="flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <CardTitle className="flex items-center gap-2 text-lg">
              <FileText className="h-5 w-5 text-blue-600" aria-hidden="true" />
              Student Financial Profile Selector
            </CardTitle>
            <CardDescription>
              Select any admitted student to open their immutable fee breakdown, payment receipts,
              Take Payment form, and reversal history.
            </CardDescription>
          </div>
          <Link to="/admission">
            <Button>
              <UserPlus className="h-4 w-4" aria-hidden="true" />
              Admit New Student
            </Button>
          </Link>
        </CardHeader>

        <CardContent className="space-y-4">
          <div className="relative max-w-md">
            <Search
              className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400"
              aria-hidden="true"
            />
            <Input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter by student name, mobile, or program..."
              aria-label="Filter students for details"
              className="pl-9"
            />
          </div>

          <ErrorAlert
            message={error instanceof Error ? error.message : null}
            onRetry={() => void refetch()}
          />

          {isLoading ? (
            <TableSkeleton rows={5} columns={5} />
          ) : filtered.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 px-6 py-10 text-center text-sm text-slate-500">
              {students.length === 0
                ? 'No students have been admitted yet. Admit a student first to view their financial profile.'
                : 'No students matched your filter criteria.'}
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Student Name</TableHead>
                  <TableHead>Mobile</TableHead>
                  <TableHead>Program</TableHead>
                  <TableHead>Remaining Due</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Profile</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((student) => (
                  <TableRow key={student.id}>
                    <TableCell className="font-semibold text-slate-900">{student.name}</TableCell>
                    <TableCell>{student.mobile}</TableCell>
                    <TableCell>{student.programName}</TableCell>
                    <TableCell className={student.due > 0 ? 'text-due' : 'text-cleared'}>
                      {formatTaka(student.due)}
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
                    <TableCell className="text-right">
                      <Link to={`/students/${student.id}`}>
                        <Button variant="secondary" size="sm">
                          Open Ledger
                          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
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
    </div>
  );
}
