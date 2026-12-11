import { useState } from 'react';
import { ErrorAlert } from '../../components/ErrorAlert';
import { LoadingState } from '../../components/LoadingState';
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
    setFeeValidationError(null);
    setFeeSuccessMessage(null);
    clearError();
  }

  function cancelEditing() {
    setEditingCourseId(null);
    setFeeInput('');
    setFeeValidationError(null);
    clearError();
  }

  async function saveCourseFee(course: Course) {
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

    const updated = await execute(course.id, numericFee);
    if (updated) {
      onCourseUpdated(updated);
      setEditingCourseId(null);
      setFeeInput('');
      setFeeSuccessMessage(
        `Updated "${updated.name}" fee to ${formatTaka(updated.fee)} for future admissions (existing students unchanged).`,
      );
    }
  }

  return (
    <div className="page-stack">
      <section className="card" aria-label="Programs List">
        <div className="card-header">
          <div>
            <h3>Programs</h3>
            <p className="muted">
              Select a program to view its courses and update current course fees.
            </p>
          </div>
          <button type="button" className="btn-secondary" onClick={onRetry} disabled={loading}>
            Refresh
          </button>
        </div>

        {loading && <LoadingState message="Loading programs..." />}
        <ErrorAlert message={error} onRetry={onRetry} />

        {!loading && !error && programs.length === 0 && (
          <div className="empty-state">
            No programs have been created yet. Create a program with courses above.
          </div>
        )}

        {!loading && programs.length > 0 && (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Program Name</th>
                  <th>Courses</th>
                  <th>Total Current Fee</th>
                  <th>Created At (BDT)</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {programs.map((program) => {
                  const totalFee = program.courses.reduce((sum, c) => sum + c.fee, 0);
                  const isSelected = selectedProgram?.id === program.id;

                  return (
                    <tr key={program.id} className={isSelected ? 'row-selected' : undefined}>
                      <td>{program.name}</td>
                      <td>{program.courses.length}</td>
                      <td>{formatTaka(totalFee)}</td>
                      <td>{formatDhakaDateTime(program.createdAt)}</td>
                      <td>
                        <button
                          type="button"
                          className="btn-secondary"
                          onClick={() => setSelectedProgramId(program.id)}
                        >
                          {isSelected ? 'Viewing' : 'View Details'}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {selectedProgram && (
        <section className="card" aria-label="Program Details">
          <div className="card-header">
            <div>
              <h3>Program Details: {selectedProgram.name}</h3>
              <p className="muted">
                Updating a course fee affects future admissions only; previously admitted students
                keep their fee snapshots.
              </p>
            </div>
          </div>

          <ErrorAlert message={feeValidationError ?? feeApiError} />

          {feeSuccessMessage && (
            <div role="status" className="alert-success">
              {feeSuccessMessage}
            </div>
          )}

          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Course Name</th>
                  <th>Current Fee</th>
                  <th>Last Updated (BDT)</th>
                  <th>Update Fee</th>
                </tr>
              </thead>
              <tbody>
                {selectedProgram.courses.map((course) => {
                  const isEditing = editingCourseId === course.id;

                  return (
                    <tr key={course.id}>
                      <td>{course.name}</td>
                      <td>{formatTaka(course.fee)}</td>
                      <td>{formatDhakaDateTime(course.updatedAt)}</td>
                      <td>
                        {isEditing ? (
                          <div className="inline-edit-group">
                            <input
                              type="text"
                              inputMode="numeric"
                              aria-label={`New fee for ${course.name}`}
                              value={feeInput}
                              onChange={(e) => setFeeInput(e.target.value)}
                              disabled={isSubmitting}
                            />
                            <button
                              type="button"
                              className="btn-primary"
                              onClick={() => void saveCourseFee(course)}
                              disabled={isSubmitting}
                            >
                              {isSubmitting ? 'Saving...' : 'Save Fee'}
                            </button>
                            <button
                              type="button"
                              className="btn-secondary"
                              onClick={cancelEditing}
                              disabled={isSubmitting}
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            className="btn-secondary"
                            onClick={() => startEditingCourse(course)}
                          >
                            Edit Fee
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
