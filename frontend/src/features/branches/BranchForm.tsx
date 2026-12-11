import { useState, type FormEvent } from 'react';
import { ErrorAlert } from '../../components/ErrorAlert';
import { useAsyncAction } from '../../hooks/useAsyncAction';
import { createBranch } from './branchesApi';
import type { Branch } from './types';

interface BranchFormProps {
  onBranchCreated: (branch: Branch) => void;
}

export function BranchForm({ onBranchCreated }: BranchFormProps) {
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [validationError, setValidationError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const {
    execute,
    isSubmitting,
    error: apiError,
    clearError,
  } = useAsyncAction(async (trimmedName: string, trimmedCode: string) => {
    return createBranch({
      name: trimmedName,
      ...(trimmedCode ? { code: trimmedCode } : {}),
    });
  });

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setValidationError(null);
    setSuccessMessage(null);
    clearError();

    const trimmedName = name.trim();
    const trimmedCode = code.trim();

    if (!trimmedName) {
      setValidationError('Branch name is required.');
      return;
    }

    if (trimmedName.length > 120) {
      setValidationError('Branch name must not exceed 120 characters.');
      return;
    }

    if (trimmedCode && (!/^\d{3}$/.test(trimmedCode) || trimmedCode === '000')) {
      setValidationError(
        'Branch code must be a three-digit number between 001 and 999 (or leave blank to auto-assign).',
      );
      return;
    }

    const created = await execute(trimmedName, trimmedCode);
    if (created) {
      onBranchCreated(created);
      setName('');
      setCode('');
      setSuccessMessage(`Branch "${created.name}" (Code ${created.code}) created successfully.`);
    }
  }

  return (
    <form onSubmit={(e) => void handleSubmit(e)} className="card" noValidate>
      <h3>Add New Branch</h3>
      <p className="muted">
        Leave Branch Code blank to automatically assign the next sequential 3-digit receipt prefix
        (001–999).
      </p>

      <div className="form-grid">
        <div className="form-field">
          <label htmlFor="branch-name">Branch Name *</label>
          <input
            id="branch-name"
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g., Dhaka Main"
            maxLength={120}
            disabled={isSubmitting}
            required
          />
        </div>

        <div className="form-field">
          <label htmlFor="branch-code">Branch Code (Optional, 001–999)</label>
          <input
            id="branch-code"
            type="text"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            placeholder="Auto"
            maxLength={3}
            disabled={isSubmitting}
          />
        </div>
      </div>

      <ErrorAlert message={validationError ?? apiError} />

      {successMessage && (
        <div role="status" className="alert-success">
          {successMessage}
        </div>
      )}

      <div className="form-actions">
        <button type="submit" className="btn-primary" disabled={isSubmitting}>
          {isSubmitting ? 'Creating Branch...' : 'Create Branch'}
        </button>
      </div>
    </form>
  );
}
