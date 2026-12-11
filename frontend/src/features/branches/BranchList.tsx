import { RefreshCw } from 'lucide-react';
import { ErrorAlert } from '../../components/ErrorAlert';
import { Badge } from '../../components/ui/badge';
import { Button } from '../../components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '../../components/ui/card';
import { TableSkeleton } from '../../components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '../../components/ui/table';
import { formatDhakaDateTime } from '../../utils/dhakaTime';
import type { Branch } from './types';

interface BranchListProps {
  branches: Branch[];
  loading: boolean;
  error: string | null;
  onRetry: () => void;
}

export function BranchList({ branches, loading, error, onRetry }: BranchListProps) {
  return (
    <section aria-label="Branch List">
      <Card>
        <CardHeader className="flex-row items-start justify-between gap-4 space-y-0">
          <div>
            <CardTitle>Branches</CardTitle>
            <CardDescription>
              All configured institute branches and their 3-digit receipt code prefixes.
            </CardDescription>
          </div>
          <Button type="button" variant="secondary" size="sm" onClick={onRetry} disabled={loading}>
            <RefreshCw
              className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            Refresh
          </Button>
        </CardHeader>

        <CardContent className="space-y-4">
          {loading && <TableSkeleton rows={3} columns={4} />}
          <ErrorAlert message={error} onRetry={onRetry} />

          {!loading && !error && branches.length === 0 && (
            <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 px-6 py-8 text-center text-sm text-slate-500">
              No branches have been added yet. Create your first branch above.
            </div>
          )}

          {!loading && branches.length > 0 && (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Code</TableHead>
                  <TableHead>Branch Name</TableHead>
                  <TableHead>Receipt Prefix</TableHead>
                  <TableHead>Created At (BDT)</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {branches.map((branch) => (
                  <TableRow key={branch.id}>
                    <TableCell>
                      <Badge variant="default" className="font-mono">
                        {branch.code}
                      </Badge>
                    </TableCell>
                    <TableCell className="font-semibold text-slate-900">{branch.name}</TableCell>
                    <TableCell>
                      <code className="rounded bg-slate-100 px-2 py-0.5 text-xs text-slate-700">
                        {branch.code}XXXXXXX
                      </code>
                    </TableCell>
                    <TableCell className="text-xs text-slate-500">
                      {formatDhakaDateTime(branch.createdAt)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </section>
  );
}
