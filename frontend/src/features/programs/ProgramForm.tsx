import { useState, type FormEvent } from 'react';
import { ErrorAlert } from '../../components/ErrorAlert';
import { useAsyncAction } from '../../hooks/useAsyncAction';
import { isWholePositiveTaka } from '../../validation/common';
import { createProgram } from './programsApi';
import type { CreateProgramPayload, Program } from './types';

interface CourseRowDraft {
  key: number;
  name: string;
  fee: string;
}

interface ProgramFormProps {
  onProgramCreated: (program: Program) => void;
}

export function ProgramForm({ onProgramCreated }: ProgramFormProps) {
  const [name, setName] = useState('');
  const [batch, setBatch] = useState('');
  const [nextRowKey, setNextRowKey] = useState(2);
  const [courseRows, setCourseRows] = useState<CourseRowDraft[]>([{ key: 1, name: '', fee: '' }]);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const {
    execute,
    isSubmitting,
    error: apiError,
    clearError,
  } = useAsyncAction(async (payload: CreateProgramPayload) => createProgram(payload));

  function addCourseRow() {
    setCourseRows((prev) => [...prev, { key: nextRowKey, name: '', fee: '' }]);
    setNextRowKey((k) => k + 1);
  }

  function removeCourseRow(key: number) {
    setCourseRows((prev) => (prev.length > 1 ? prev.filter((row) => row.key !== key) : prev));
  }

  function updateCourseRow(key: number, field: 'name' | 'fee', value: string) {
    setCourseRows((prev) =>
      prev.map((row) => (row.key === key ? { ...row, [field]: value } : row)),
    );
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setValidationError(null);
    setSuccessMessage(null);
    clearError();

    const trimmedName = name.trim();
    const trimmedBatch = batch.trim();

    if (!trimmedName) {
      setValidationError('Program name is required.');
      return;
    }

    const fullPreviewName = trimmedBatch ? `${trimmedName} - ${trimmedBatch}` : trimmedName;
    if (fullPreviewName.length > 150) {
      setValidationError('Program name and batch combined must not exceed 150 characters.');
      return;
    }

    if (courseRows.length === 0) {
      setValidationError('At least one course must be assigned to the program.');
      return;
    }

    const seenNames = new Set<string>();
    const parsedCourses: { name: string; fee: number }[] = [];

    for (let i = 0; i < courseRows.length; i++) {
      const courseName = courseRows[i].name.trim();
      const rawFee = courseRows[i].fee.trim();

      if (!courseName) {
        setValidationError(`Course #${i + 1} name is required.`);
        return;
      }

      if (courseName.length > 150) {
        setValidationError(`Course "${courseName}" name must not exceed 150 characters.`);
        return;
      }

      const lowerName = courseName.toLowerCase();
      if (seenNames.has(lowerName)) {
        setValidationError(`Duplicate course name "${courseName}" within the same program.`);
        return;
      }
      seenNames.add(lowerName);

      if (!/^\d+$/.test(rawFee)) {
        setValidationError(`Course "${courseName}" fee must be a positive whole-Taka integer.`);
        return;
      }

      const feeValue = Number(rawFee);
      if (!isWholePositiveTaka(feeValue)) {
        setValidationError(`Course "${courseName}" fee must be greater than 0 BDT.`);
        return;
      }

      parsedCourses.push({ name: courseName, fee: feeValue });
    }

    const created = await execute({
      name: trimmedName,
      ...(trimmedBatch ? { batch: trimmedBatch } : {}),
      courses: parsedCourses,
    });

    if (created) {
      onProgramCreated(created);
      setName('');
      setBatch('');
      setCourseRows([{ key: nextRowKey, name: '', fee: '' }]);
      setNextRowKey((k) => k + 1);
      setSuccessMessage(
        `Program "${created.name}" created with ${created.courses.length} course(s).`,
      );
    }
  }

  return (
    <form onSubmit={(e) => void handleSubmit(e)} className="card" noValidate>
      <h3>Create Program with Courses</h3>
      <p className="muted">
        Define program name, optional batch information, and one or more courses with whole-Taka
        fees.
      </p>

      <div className="form-grid">
        <div className="form-field">
          <label htmlFor="program-name">Program Name *</label>
          <input
            id="program-name"
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g., Web Development"
            maxLength={150}
            disabled={isSubmitting}
            required
          />
        </div>

        <div className="form-field">
          <label htmlFor="program-batch">Batch Information (Optional)</label>
          <input
            id="program-batch"
            type="text"
            value={batch}
            onChange={(e) => setBatch(e.target.value)}
            placeholder="e.g., Spring 2027 Batch"
            maxLength={80}
            disabled={isSubmitting}
          />
        </div>
      </div>

      <div className="courses-builder">
        <div className="card-header">
          <h4>Courses &amp; Initial Fees</h4>
          <button
            type="button"
            className="btn-secondary"
            onClick={addCourseRow}
            disabled={isSubmitting}
          >
            + Add Course
          </button>
        </div>

        {courseRows.map((row, idx) => (
          <div key={row.key} className="course-row">
            <div className="form-field">
              <label htmlFor={`course-name-${row.key}`}>Course #{idx + 1} Name *</label>
              <input
                id={`course-name-${row.key}`}
                type="text"
                value={row.name}
                onChange={(e) => updateCourseRow(row.key, 'name', e.target.value)}
                placeholder="e.g., Frontend"
                maxLength={150}
                disabled={isSubmitting}
              />
            </div>

            <div className="form-field">
              <label htmlFor={`course-fee-${row.key}`}>Fee (BDT) *</label>
              <input
                id={`course-fee-${row.key}`}
                type="text"
                inputMode="numeric"
                value={row.fee}
                onChange={(e) => updateCourseRow(row.key, 'fee', e.target.value)}
                placeholder="e.g., 12000"
                disabled={isSubmitting}
              />
            </div>

            <div className="course-row-actions">
              <button
                type="button"
                className="btn-secondary"
                onClick={() => removeCourseRow(row.key)}
                disabled={isSubmitting || courseRows.length === 1}
              >
                Remove
              </button>
            </div>
          </div>
        ))}
      </div>

      <ErrorAlert message={validationError ?? apiError} />

      {successMessage && (
        <div role="status" className="alert-success">
          {successMessage}
        </div>
      )}

      <div className="form-actions">
        <button type="submit" className="btn-primary" disabled={isSubmitting}>
          {isSubmitting ? 'Creating Program...' : 'Create Program'}
        </button>
      </div>
    </form>
  );
}
