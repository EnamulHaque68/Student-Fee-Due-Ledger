import { useState } from 'react';
import { CheckCircle2, Edit3, Eye, RefreshCw, ShieldCheck } from 'lucide-react';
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
import { Dialog } from '../../components/ui/dialog';
import { Input } from '../../components/ui/input';
import { TableSkeleton } from '../../components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '../../components/ui/table';
import { useAsyncAction } from '../../hooks/useAsyncAction';
import { formatTaka } from '../../utils/currency';
import { formatDhakaDateTime } from '../../utils/dhakaTime';
import { isWholePositiveTaka } from '../../validation/common';
import { updateCourseFee } from './programsApi';
import type { Course, Program } from './types';

interface ProgramListProps {
  programs: Program[];
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  onCourseUpdated: (course: Course) => void;
}

export function ProgramList({
  programs,
  loading,
  error,
  onRetry,
  onCourseUpdated,
}: ProgramListProps) {
  const [selectedProgramId, setSelectedProgramId] = useState<string | null>(null);
  const [editingCourseId, setEditingCourseId] = useState<string | null>(null);
  const [feeInput, setFeeInput] = useState('');
  const [confirmTarget, setConfirmTarget] = useState<{ course: Course; nextFee: number } | null>(
    null,
  );
  const [feeValidationError, setFeeValidationError] = useState<string | null>(null);
  const [feeSuccessMessage, setFeeSuccessMessage] = useState<string | null>(null);

  const {
    execute,
    isSubmitting,
    error: feeApiError,
    clearError,
  } = useAsyncAction(async (courseId: string, fee: number) => updateCourseFee(courseId, { fee }));

  const selectedProgram = programs.find((p) => p.id === selectedProgramId) ?? programs[0] ?? null;

  function startEditingCourse(course: Course) {
    setEditingCourseId(course.id);
    setFeeInput(String(course.fee));
    setConfirmTarget(null);
    setFeeValidationError(null);
    setFeeSuccessMessage(null);
    clearError();
  }

  function cancelEditing() {
    setEditingCourseId(null);
    setFeeInput('');
    setConfirmTarget(null);
    setFeeValidationError(null);
    clearError();
  }

  function requestCourseFeeConfirmation(course: Course) {
    setFeeValidationError(null);
    setFeeSuccessMessage(null);
    clearError();

    const trimmed = feeInput.trim();
    if (!/^\d+$/.test(trimmed)) {
      setFeeValidationError('Course fee must be a positive whole-Taka integer.');
      return;
    }

    const numericFee = Number(trimmed);
    if (!isWholePositiveTaka(numericFee)) {
      setFeeValidationError('Course fee must be greater than 0 BDT.');
      return;
    }

    setConfirmTarget({ course, nextFee: numericFee });
  }

  async function confirmSaveCourseFee() {
    if (!confirmTarget) return;

    const updated = await execute(confirmTarget.course.id, confirmTarget.nextFee);
    if (updated) {
      onCourseUpdated(updated);
      setConfirmTarget(null);
      setEditingCourseId(null);
      setFeeInput('');
      setFeeSuccessMessage(
        `Updated "${updated.name}" fee to ${formatTaka(updated.fee)} for future admissions (existing students unchanged).`,
      );
    }
  }

  return (
    <div className="space-y-6">
      <section aria-label="Programs List">
        <Card>
          <CardHeader className="flex-row items-start justify-between gap-4 space-y-0">
            <div>
              <CardTitle>Programs</CardTitle>
              <CardDescription>
                Select a program to view its courses and update current course fees.
              </CardDescription>
            </div>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={onRetry}
              disabled={loading}
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              Refresh
            </Button>
          </CardHeader>

          <CardContent className="space-y-4">
            {loading && <TableSkeleton rows={4} columns={5} />}
            <ErrorAlert message={error} onRetry={onRetry} />

            {!loading && !error && programs.length === 0 && (
              <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 px-6 py-8 text-center text-sm text-slate-500">
                No programs have been created yet. Create a program with courses above.
              </div>
            )}

            {!loading && programs.length > 0 && (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Program Name</TableHead>
                    <TableHead>Courses</TableHead>
                    <TableHead>Total Current Fee</TableHead>
                    <TableHead>Created At (BDT)</TableHead>
                    <TableHead className="text-right">Action</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {programs.map((program) => {
                    const totalFee = program.courses.reduce((sum, c) => sum + c.fee, 0);
                    const isSelected = selectedProgram?.id === program.id;

                    return (
                      <TableRow
                        key={program.id}
                        className={isSelected ? 'row-selected' : undefined}
                      >
                        <TableCell className="font-semibold text-slate-900">
                          {program.name}
                        </TableCell>
                        <TableCell>
                          <Badge variant="secondary">{program.courses.length} courses</Badge>
                        </TableCell>
                        <TableCell className="font-semibold">{formatTaka(totalFee)}</TableCell>
                        <TableCell className="text-xs text-slate-500">
                          {formatDhakaDateTime(program.createdAt)}
                        </TableCell>
                        <TableCell className="text-right">
                          <Button
                            type="button"
                            variant={isSelected ? 'default' : 'secondary'}
                            size="sm"
                            onClick={() => setSelectedProgramId(program.id)}
                          >
                            <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                            {isSelected ? 'Viewing' : 'View Details'}
                          </Button>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      </section>

      {selectedProgram && (
        <section aria-label="Program Details">
          <Card>
            <CardHeader>
              <CardTitle>Program Details: {selectedProgram.name}</CardTitle>
              <CardDescription className="flex items-center gap-1.5">
                <ShieldCheck className="h-4 w-4 shrink-0 text-blue-600" aria-hidden="true" />
                Updating a course fee affects future admissions only; previously admitted students
                keep their immutable admission fee snapshots.
              </CardDescription>
            </CardHeader>

            <CardContent className="space-y-4">
              <ErrorAlert message={feeValidationError ?? feeApiError} />

              {feeSuccessMessage && (
                <div
                  role="status"
                  className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800"
                >
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
                  <span>{feeSuccessMessage}</span>
                </div>
              )}

              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Course Name</TableHead>
                    <TableHead>Current Fee</TableHead>
                    <TableHead>Last Updated (BDT)</TableHead>
                    <TableHead className="text-right">Update Fee</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {selectedProgram.courses.map((course) => {
                    const isEditing = editingCourseId === course.id;

                    return (
                      <TableRow key={course.id}>
                        <TableCell className="font-semibold text-slate-900">
                          {course.name}
                        </TableCell>
                        <TableCell className="font-semibold">{formatTaka(course.fee)}</TableCell>
                        <TableCell className="text-xs text-slate-500">
                          {formatDhakaDateTime(course.updatedAt)}
                        </TableCell>
                        <TableCell className="text-right">
                          {isEditing ? (
                            <div className="inline-flex flex-wrap items-center justify-end gap-2">
                              <Input
                                type="text"
                                inputMode="numeric"
                                aria-label={`New fee for ${course.name}`}
                                value={feeInput}
                                onChange={(e) => setFeeInput(e.target.value)}
                                disabled={isSubmitting}
                                className="w-28"
                              />
                              <Button
                                type="button"
                                size="sm"
                                onClick={() => requestCourseFeeConfirmation(course)}
                                disabled={isSubmitting}
                              >
                                {isSubmitting ? 'Saving...' : 'Save Fee'}
                              </Button>
                              <Button
                                type="button"
                                variant="secondary"
                                size="sm"
                                onClick={cancelEditing}
                                disabled={isSubmitting}
                              >
                                Cancel
                              </Button>
                            </div>
                          ) : (
                            <Button
                              type="button"
                              variant="secondary"
                              size="sm"
                              onClick={() => startEditingCourse(course)}
                            >
                              <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                              Edit Fee
                            </Button>
                          )}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </section>
      )}

      <Dialog
        open={Boolean(confirmTarget)}
        onOpenChange={(open) => {
          if (!open && !isSubmitting) setConfirmTarget(null);
        }}
        titleId="confirm-fee-title"
      >
        {confirmTarget && (
          <div className="space-y-4">
            <div>
              <h3 id="confirm-fee-title" className="text-lg font-bold text-slate-900">
                Confirm Course Fee Update
              </h3>
              <p className="mt-1 text-sm text-slate-500">
                Review the new fee below. Existing student admission snapshots remain completely
                unchanged.
              </p>
            </div>

            <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm">
              <div className="flex justify-between">
                <span className="text-slate-500">Course</span>
                <span className="font-semibold text-slate-900">{confirmTarget.course.name}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Current Fee</span>
                <span className="font-medium text-slate-700">
                  {formatTaka(confirmTarget.course.fee)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">New Fee</span>
                <span className="font-bold text-blue-700">{formatTaka(confirmTarget.nextFee)}</span>
              </div>
            </div>

            <ErrorAlert message={feeApiError} />

            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="secondary"
                onClick={() => setConfirmTarget(null)}
                disabled={isSubmitting}
              >
                Cancel
              </Button>
              <Button
                type="button"
                onClick={() => void confirmSaveCourseFee()}
                disabled={isSubmitting}
              >
                {isSubmitting ? 'Updating...' : 'Confirm Fee Update'}
              </Button>
            </div>
          </div>
        )}
      </Dialog>
    </div>
  );
}
