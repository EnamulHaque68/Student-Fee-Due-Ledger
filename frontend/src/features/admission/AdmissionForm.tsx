import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  ArrowRight,
  BookOpen,
  Calculator,
  CheckCircle2,
  Percent,
  ShieldCheck,
  User,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { ErrorAlert } from '../../components/ErrorAlert';
import { LoadingState } from '../../components/LoadingState';
import { Badge } from '../../components/ui/badge';
import { Button } from '../../components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '../../components/ui/card';
import { Input } from '../../components/ui/input';
import { Label } from '../../components/ui/label';
import { Select } from '../../components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from '../../components/ui/table';
import { useAsyncAction } from '../../hooks/useAsyncAction';
import { formatTaka } from '../../utils/currency';
import { formatDhakaDateTime } from '../../utils/dhakaTime';
import { useBranchContext } from '../branches/BranchContext';
import { usePrograms } from '../programs/usePrograms';
import { admitStudent } from './admissionApi';
import { calculateFeePreview } from './feePreview';
import type { AdmitStudentPayload, StudentAdmissionResult } from './types';

function parseDiscountInput(raw: string): { valid: boolean; value: number; message?: string } {
  const trimmed = raw.trim();
  if (trimmed === '') {
    return { valid: true, value: 0 };
  }

  if (!/^\d+(\.\d{1,2})?$/.test(trimmed)) {
    return {
      valid: false,
      value: 0,
      message: 'Discount percentage must be between 0 and 100 with at most 2 decimal places.',
    };
  }

  const parsed = Number(trimmed);
  if (!Number.isFinite(parsed) || parsed < 0 || parsed > 100) {
    return {
      valid: false,
      value: 0,
      message: 'Discount percentage must be between 0 and 100.',
    };
  }

  return { valid: true, value: parsed };
}

export function AdmissionForm() {
  const {
    branches,
    activeBranchId,
    loading: branchesLoading,
    error: branchesError,
    reloadBranches,
  } = useBranchContext();
  const {
    programs,
    loading: programsLoading,
    error: programsError,
    reloadPrograms,
  } = usePrograms();

  const [branchId, setBranchId] = useState('');
  const [name, setName] = useState('');
  const [mobile, setMobile] = useState('');
  const [programId, setProgramId] = useState('');
  const [selectedCourseIds, setSelectedCourseIds] = useState<string[]>([]);
  const [discountInput, setDiscountInput] = useState('0');
  const [validationError, setValidationError] = useState<string | null>(null);
  const [savedAdmission, setSavedAdmission] = useState<StudentAdmissionResult | null>(null);

  useEffect(() => {
    if (!branchId && activeBranchId) {
      setBranchId(activeBranchId);
    }
  }, [activeBranchId, branchId]);

  useEffect(() => {
    if (!programId && programs.length > 0) {
      setProgramId(programs[0].id);
    }
  }, [programs, programId]);

  const selectedProgram = useMemo(
    () => programs.find((p) => p.id === programId) ?? null,
    [programs, programId],
  );

  const selectedCourses = useMemo(() => {
    const courses = selectedProgram?.courses ?? [];
    const idSet = new Set(selectedCourseIds);
    return courses.filter((c) => idSet.has(c.id));
  }, [selectedProgram, selectedCourseIds]);

  const discountState = useMemo(() => parseDiscountInput(discountInput), [discountInput]);

  const livePreview = useMemo(
    () => calculateFeePreview(selectedCourses, discountState.valid ? discountState.value : 0),
    [selectedCourses, discountState],
  );

  const {
    execute,
    isSubmitting,
    error: apiError,
    clearError,
  } = useAsyncAction(async (payload: AdmitStudentPayload) => admitStudent(payload));

  function handleProgramChange(nextProgramId: string) {
    setProgramId(nextProgramId);
    setSelectedCourseIds([]);
    setValidationError(null);
    clearError();
  }

  function toggleCourse(courseId: string) {
    setSelectedCourseIds((prev) =>
      prev.includes(courseId) ? prev.filter((id) => id !== courseId) : [...prev, courseId],
    );
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setValidationError(null);
    clearError();

    if (!branchId) {
      setValidationError('Please select an admission branch.');
      return;
    }

    const trimmedName = name.trim();
    if (!trimmedName) {
      setValidationError('Student name is required.');
      return;
    }

    if (trimmedName.length > 150) {
      setValidationError('Student name must not exceed 150 characters.');
      return;
    }

    const trimmedMobile = mobile.trim();
    if (!trimmedMobile) {
      setValidationError('Mobile number is required.');
      return;
    }

    if (trimmedMobile.length > 30) {
      setValidationError('Mobile number must not exceed 30 characters.');
      return;
    }

    if (!programId) {
      setValidationError('Please select a program.');
      return;
    }

    if (selectedCourseIds.length === 0) {
      setValidationError('Please select at least one course.');
      return;
    }

    if (!discountState.valid) {
      setValidationError(discountState.message ?? 'Invalid discount percentage.');
      return;
    }

    const result = await execute({
      branchId,
      name: trimmedName,
      mobile: trimmedMobile,
      programId,
      courseIds: selectedCourseIds,
      discountPercent: discountState.value,
    });

    if (result) {
      setSavedAdmission(result);
      setName('');
      setMobile('');
      setSelectedCourseIds([]);
      setDiscountInput('0');
    }
  }

  const loadingCatalog = branchesLoading || programsLoading;

  return (
    <div className="space-y-6">
      <form onSubmit={(e) => void handleSubmit(e)} noValidate>
        {loadingCatalog && <LoadingState message="Loading branches and programs..." />}
        <div className="space-y-3">
          <ErrorAlert message={branchesError} onRetry={() => void reloadBranches()} />
          <ErrorAlert message={programsError} onRetry={() => void reloadPrograms()} />
        </div>

        {!loadingCatalog && (branches.length === 0 || programs.length === 0) ? (
          <Card>
            <CardContent className="p-6 text-center text-sm text-slate-600">
              {branches.length === 0
                ? 'No branches exist yet. Create a branch on the Setup Management page first.'
                : 'No programs exist yet. Create a program with courses on the Setup Management page first.'}
            </CardContent>
          </Card>
        ) : (
          branches.length > 0 &&
          programs.length > 0 && (
            <div className="grid gap-6 lg:grid-cols-12 lg:items-start">
              {/* Left Column: Structured Form Sections */}
              <div className="space-y-6 lg:col-span-7">
                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <User className="h-4 w-4 text-blue-600" aria-hidden="true" />
                      A. Student Information
                    </CardTitle>
                    <CardDescription>
                      Enter student identity and the admission branch.
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="grid gap-4 sm:grid-cols-2">
                    <div className="space-y-1.5 sm:col-span-2">
                      <Label htmlFor="admission-branch">Admission Branch *</Label>
                      <Select
                        id="admission-branch"
                        value={branchId}
                        onChange={(e) => setBranchId(e.target.value)}
                        disabled={isSubmitting}
                      >
                        {branches.map((branch) => (
                          <option key={branch.id} value={branch.id}>
                            [{branch.code}] {branch.name}
                          </option>
                        ))}
                      </Select>
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="admission-student-name">Student Name *</Label>
                      <Input
                        id="admission-student-name"
                        type="text"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="e.g., Tariqul Islam"
                        maxLength={150}
                        disabled={isSubmitting}
                      />
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="admission-student-mobile">Mobile Number *</Label>
                      <Input
                        id="admission-student-mobile"
                        type="text"
                        value={mobile}
                        onChange={(e) => setMobile(e.target.value)}
                        placeholder="e.g., 01711000111"
                        maxLength={30}
                        disabled={isSubmitting}
                      />
                    </div>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <BookOpen className="h-4 w-4 text-blue-600" aria-hidden="true" />
                      B. Academic Information
                    </CardTitle>
                    <CardDescription>
                      Choose a program and select one or more courses to enroll.
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="space-y-1.5">
                      <Label htmlFor="admission-program">Program *</Label>
                      <Select
                        id="admission-program"
                        value={programId}
                        onChange={(e) => handleProgramChange(e.target.value)}
                        disabled={isSubmitting}
                      >
                        {programs.map((program) => (
                          <option key={program.id} value={program.id}>
                            {program.name}
                          </option>
                        ))}
                      </Select>
                    </div>

                    {selectedProgram && (
                      <fieldset className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                        <legend className="px-1 text-xs font-semibold text-slate-700">
                          Select Courses for {selectedProgram.name} *
                        </legend>
                        <div className="grid gap-2 sm:grid-cols-2">
                          {(selectedProgram.courses ?? []).map((course) => {
                            const checked = selectedCourseIds.includes(course.id);
                            return (
                              <label
                                key={course.id}
                                className={`flex cursor-pointer items-center justify-between rounded-xl border px-3 py-2.5 text-sm transition-colors ${
                                  checked
                                    ? 'border-blue-500 bg-blue-50/80 text-blue-950'
                                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                                }`}
                              >
                                <span className="flex items-center gap-2.5">
                                  <input
                                    type="checkbox"
                                    checked={checked}
                                    onChange={() => toggleCourse(course.id)}
                                    disabled={isSubmitting}
                                    className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                                  />
                                  <span className="font-medium">{course.name}</span>
                                </span>
                                <span className="font-semibold text-slate-900">
                                  {formatTaka(course.fee)}
                                </span>
                              </label>
                            );
                          })}
                        </div>
                      </fieldset>
                    )}
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <Percent className="h-4 w-4 text-blue-600" aria-hidden="true" />
                      C. Discount
                    </CardTitle>
                    <CardDescription>
                      Whole-Taka discount rounded with MidpointAwayFromZero (0–100%, max 2
                      decimals).
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    <div className="max-w-xs space-y-1.5">
                      <Label htmlFor="admission-discount">Discount % (0–100, max 2 decimals)</Label>
                      <Input
                        id="admission-discount"
                        type="text"
                        inputMode="decimal"
                        value={discountInput}
                        onChange={(e) => setDiscountInput(e.target.value)}
                        placeholder="0"
                        disabled={isSubmitting}
                      />
                    </div>
                  </CardContent>
                </Card>
              </div>

              {/* Right Column: Sticky Fee Summary */}
              <div className="space-y-5 lg:sticky lg:top-24 lg:col-span-5">
                <section aria-label="Live Fee Preview">
                  <Card>
                    <CardHeader>
                      <CardTitle className="flex items-center gap-2">
                        <Calculator className="h-4 w-4 text-blue-600" aria-hidden="true" />
                        D. Fee Summary
                      </CardTitle>
                      <CardDescription>
                        Live Fee Preview (Estimated — Server Calculation Authoritative)
                      </CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-4">
                      {selectedCourses.length === 0 ? (
                        <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 px-4 py-6 text-center text-sm text-slate-500">
                          Select one or more courses on the left to preview course-wise fees,
                          discount allocation, and payable total.
                        </div>
                      ) : (
                        <Table>
                          <TableHeader>
                            <TableRow>
                              <TableHead>Course</TableHead>
                              <TableHead>Fee</TableHead>
                              <TableHead>Discount</TableHead>
                              <TableHead>Payable</TableHead>
                            </TableRow>
                          </TableHeader>
                          <TableBody>
                            {livePreview.courses.map((line) => (
                              <TableRow key={line.courseId}>
                                <TableCell className="font-medium text-slate-900">
                                  {line.courseName}
                                </TableCell>
                                <TableCell>{formatTaka(line.fee)}</TableCell>
                                <TableCell className="text-amber-700">
                                  -{formatTaka(line.discount)}
                                </TableCell>
                                <TableCell className="font-semibold text-slate-900">
                                  {formatTaka(line.payable)}
                                </TableCell>
                              </TableRow>
                            ))}
                          </TableBody>
                          <TableFooter>
                            <TableRow>
                              <TableCell>Total</TableCell>
                              <TableCell>{formatTaka(livePreview.totalFee)}</TableCell>
                              <TableCell className="text-amber-700">
                                -{formatTaka(livePreview.totalDiscount)}
                              </TableCell>
                              <TableCell className="text-blue-700">
                                {formatTaka(livePreview.totalPayable)}
                              </TableCell>
                            </TableRow>
                          </TableFooter>
                        </Table>
                      )}

                      <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-sm">
                        <div className="flex justify-between text-slate-600">
                          <span>Total Fee</span>
                          <span className="font-semibold text-slate-900">
                            {formatTaka(livePreview.totalFee)}
                          </span>
                        </div>
                        <div className="flex justify-between text-slate-600">
                          <span>Discount Amount</span>
                          <span className="font-semibold text-amber-700">
                            {formatTaka(livePreview.totalDiscount)}
                          </span>
                        </div>
                        <div className="flex justify-between border-t border-slate-200 pt-2 text-base font-bold text-slate-900">
                          <span>Final Payable Amount</span>
                          <span className="text-blue-700">
                            {formatTaka(livePreview.totalPayable)}
                          </span>
                        </div>
                      </div>

                      <ErrorAlert message={validationError ?? apiError} />

                      <Button type="submit" size="lg" className="w-full" disabled={isSubmitting}>
                        {isSubmitting ? 'Admitting Student...' : 'Save Admission'}
                      </Button>

                      <div className="flex items-start gap-2 rounded-xl bg-blue-50/70 px-3 py-2.5 text-xs text-blue-900">
                        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-blue-600" />
                        <span>
                          Admission freezes current course fees into immutable PostgreSQL snapshots.
                        </span>
                      </div>
                    </CardContent>
                  </Card>
                </section>
              </div>
            </div>
          )
        )}
      </form>

      {savedAdmission && (
        <section aria-label="Saved Admission Snapshot">
          <Card className="border-emerald-200">
            <CardHeader className="bg-emerald-50/60">
              <div
                role="status"
                className="flex flex-wrap items-center justify-between gap-3 text-sm font-medium text-emerald-900"
              >
                <span className="flex items-center gap-2">
                  <CheckCircle2 className="h-5 w-5 text-emerald-600" aria-hidden="true" />
                  <span>
                    Student <strong>{savedAdmission.name}</strong> admitted to{' '}
                    <strong>{savedAdmission.programName}</strong> at{' '}
                    <strong>{savedAdmission.branchName}</strong> (Admitted:{' '}
                    {formatDhakaDateTime(savedAdmission.admittedAt)}).
                  </span>
                </span>
                <Badge variant="success">Authoritative Snapshot Saved</Badge>
              </div>
            </CardHeader>
            <CardContent className="space-y-4 pt-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-base font-bold text-slate-900">Authoritative Fee Snapshot</h3>
                <p className="text-sm text-slate-600">
                  Mobile: <strong>{savedAdmission.mobile}</strong> · Discount:{' '}
                  <strong>{savedAdmission.discountPercent}%</strong> · Due:{' '}
                  <strong className="text-blue-700">{formatTaka(savedAdmission.due)}</strong>
                </p>
              </div>

              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Course</TableHead>
                    <TableHead>Fee</TableHead>
                    <TableHead>Discount</TableHead>
                    <TableHead>Payable</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {savedAdmission.courses.map((c) => (
                    <TableRow key={c.courseId}>
                      <TableCell className="font-semibold text-slate-900">{c.courseName}</TableCell>
                      <TableCell>{formatTaka(c.fee)}</TableCell>
                      <TableCell>{formatTaka(c.discount)}</TableCell>
                      <TableCell className="font-semibold">{formatTaka(c.payable)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
                <TableFooter>
                  <TableRow>
                    <TableCell>Total</TableCell>
                    <TableCell>{formatTaka(savedAdmission.totalFee)}</TableCell>
                    <TableCell>{formatTaka(savedAdmission.totalDiscount)}</TableCell>
                    <TableCell>{formatTaka(savedAdmission.totalPayable)}</TableCell>
                  </TableRow>
                </TableFooter>
              </Table>

              <div>
                <Link to={`/students/${savedAdmission.id}`}>
                  <Button>
                    Go to Student Details &amp; Take Payment
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Button>
                </Link>
              </div>
            </CardContent>
          </Card>
        </section>
      )}
    </div>
  );
}
