import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { ErrorAlert } from '../../components/ErrorAlert';
import { LoadingState } from '../../components/LoadingState';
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
    <div className="page-stack">
      <form onSubmit={(e) => void handleSubmit(e)} className="card" noValidate>
        <h3>Admit Student</h3>
        <p className="muted">
          Select branch, program, one or more courses, and optional discount % (0–100, max 2
          decimals).
        </p>

        {loadingCatalog && <LoadingState message="Loading branches and programs..." />}
        <ErrorAlert message={branchesError} onRetry={() => void reloadBranches()} />
        <ErrorAlert message={programsError} onRetry={() => void reloadPrograms()} />

        {!loadingCatalog && (branches.length === 0 || programs.length === 0) && (
          <div className="empty-state">
            {branches.length === 0
              ? 'No branches exist yet. Create a branch on the Setup (Admin) page first.'
              : 'No programs exist yet. Create a program with courses on the Setup (Admin) page first.'}
          </div>
        )}

        {branches.length > 0 && programs.length > 0 && (
          <>
            <div className="form-grid">
              <div className="form-field">
                <label htmlFor="admission-branch">Admission Branch *</label>
                <select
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
                </select>
              </div>

              <div className="form-field">
                <label htmlFor="admission-student-name">Student Name *</label>
                <input
                  id="admission-student-name"
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g., Tariqul Islam"
                  maxLength={150}
                  disabled={isSubmitting}
                />
              </div>

              <div className="form-field">
                <label htmlFor="admission-student-mobile">Mobile Number *</label>
                <input
                  id="admission-student-mobile"
                  type="text"
                  value={mobile}
                  onChange={(e) => setMobile(e.target.value)}
                  placeholder="e.g., 01711000111"
                  maxLength={30}
                  disabled={isSubmitting}
                />
              </div>

              <div className="form-field">
                <label htmlFor="admission-program">Program *</label>
                <select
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
                </select>
              </div>

              <div className="form-field">
                <label htmlFor="admission-discount">Discount % (0–100, max 2 decimals)</label>
                <input
                  id="admission-discount"
                  type="text"
                  inputMode="decimal"
                  value={discountInput}
                  onChange={(e) => setDiscountInput(e.target.value)}
                  placeholder="0"
                  disabled={isSubmitting}
                />
              </div>
            </div>

            {selectedProgram && (
              <fieldset className="course-checklist">
                <legend>Select Courses for {selectedProgram.name} *</legend>
                {(selectedProgram.courses ?? []).map((course) => {
                  const checked = selectedCourseIds.includes(course.id);
                  return (
                    <label key={course.id} className="course-checkbox-item">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleCourse(course.id)}
                        disabled={isSubmitting}
                      />
                      <span>
                        {course.name} — <strong>{formatTaka(course.fee)}</strong>
                      </span>
                    </label>
                  );
                })}
              </fieldset>
            )}

            {selectedCourses.length > 0 && (
              <section className="preview-box" aria-label="Live Fee Preview">
                <h4>Live Fee Preview (Estimated — Server Calculation Authoritative)</h4>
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
                      {livePreview.courses.map((line) => (
                        <tr key={line.courseId}>
                          <td>{line.courseName}</td>
                          <td>{formatTaka(line.fee)}</td>
                          <td>{formatTaka(line.discount)}</td>
                          <td>{formatTaka(line.payable)}</td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot>
                      <tr>
                        <th>Total</th>
                        <th>{formatTaka(livePreview.totalFee)}</th>
                        <th>{formatTaka(livePreview.totalDiscount)}</th>
                        <th>{formatTaka(livePreview.totalPayable)}</th>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </section>
            )}

            <ErrorAlert message={validationError ?? apiError} />

            <div className="form-actions">
              <button type="submit" className="btn-primary" disabled={isSubmitting}>
                {isSubmitting ? 'Admitting Student...' : 'Save Admission'}
              </button>
            </div>
          </>
        )}
      </form>

      {savedAdmission && (
        <section className="card" aria-label="Saved Admission Snapshot">
          <div role="status" className="alert-success">
            Student <strong>{savedAdmission.name}</strong> admitted to{' '}
            <strong>{savedAdmission.programName}</strong> at{' '}
            <strong>{savedAdmission.branchName}</strong> (Admitted:{' '}
            {formatDhakaDateTime(savedAdmission.admittedAt)}).
          </div>

          <h3>Authoritative Fee Snapshot</h3>
          <p className="muted">
            Mobile: {savedAdmission.mobile} · Discount: {savedAdmission.discountPercent}% · Due:{' '}
            <strong>{formatTaka(savedAdmission.due)}</strong>
          </p>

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
                {savedAdmission.courses.map((c) => (
                  <tr key={c.courseId}>
                    <td>{c.courseName}</td>
                    <td>{formatTaka(c.fee)}</td>
                    <td>{formatTaka(c.discount)}</td>
                    <td>{formatTaka(c.payable)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <th>Total</th>
                  <th>{formatTaka(savedAdmission.totalFee)}</th>
                  <th>{formatTaka(savedAdmission.totalDiscount)}</th>
                  <th>{formatTaka(savedAdmission.totalPayable)}</th>
                </tr>
              </tfoot>
            </table>
          </div>
          <div className="form-actions">
            <Link to={`/students/${savedAdmission.id}`} className="btn-primary">
              Go to Student Details &amp; Take Payment
            </Link>
          </div>
        </section>
      )}
    </div>
  );
}
