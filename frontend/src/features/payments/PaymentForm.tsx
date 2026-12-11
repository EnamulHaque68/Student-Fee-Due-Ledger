import { useEffect, useState, type FormEvent } from 'react';
import { ErrorAlert } from '../../components/ErrorAlert';
import { useAsyncAction } from '../../hooks/useAsyncAction';
import { formatTaka } from '../../utils/currency';
import { isWholePositiveTaka } from '../../validation/common';
import { useBranchContext } from '../branches/BranchContext';
import { recordPayment } from './paymentsApi';
import type { PaymentReceipt, RecordPaymentPayload } from './types';

interface PaymentFormProps {
  studentId: string;
  due: number;
  onPaymentRecorded: (receipt: PaymentReceipt) => Promise<void> | void;
}

function createAttemptKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `pay-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

/**
 * Converts HTML datetime-local (YYYY-MM-DDTHH:mm) entered by cashier
 * as an explicit Asia/Dhaka (+06:00) ISO timestamp regardless of browser OS timezone.
 */
function toDhakaIsoTimestamp(localDateTimeInput: string): string {
  const trimmed = localDateTimeInput.trim();
  return trimmed.length === 16 ? `${trimmed}:00+06:00` : `${trimmed}+06:00`;
}

export function PaymentForm({ studentId, due, onPaymentRecorded }: PaymentFormProps) {
  const { branches, activeBranchId } = useBranchContext();
  const [branchId, setBranchId] = useState('');
  const [amountInput, setAmountInput] = useState('');
  const [receivedAtInput, setReceivedAtInput] = useState('');
  const [attemptKey, setAttemptKey] = useState<string>(() => createAttemptKey());
  const [validationError, setValidationError] = useState<string | null>(null);

  useEffect(() => {
    if (activeBranchId) {
      setBranchId(activeBranchId);
    } else if (!branchId && branches.length > 0) {
      setBranchId(branches[0].id);
    }
  }, [activeBranchId, branches, branchId]);

  const {
    execute,
    isSubmitting,
    error: apiError,
    clearError,
  } = useAsyncAction(async (payload: RecordPaymentPayload, idempotencyKey: string) => {
    return recordPayment(studentId, payload, idempotencyKey);
  });

  function handleAmountChange(next: string) {
    setAmountInput(next);
    setAttemptKey(createAttemptKey());
    setValidationError(null);
    clearError();
  }

  function handleReceivedAtChange(next: string) {
    setReceivedAtInput(next);
    setAttemptKey(createAttemptKey());
    setValidationError(null);
    clearError();
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setValidationError(null);
    clearError();

    if (!branchId) {
      setValidationError('Please select a collecting branch.');
      return;
    }

    const trimmedAmount = amountInput.trim();
    if (!/^\d+$/.test(trimmedAmount)) {
      setValidationError('Payment amount must be a positive whole-Taka integer.');
      return;
    }

    const numericAmount = Number(trimmedAmount);
    if (!isWholePositiveTaka(numericAmount)) {
      setValidationError('Payment amount must be greater than 0 BDT.');
      return;
    }

    const payload: RecordPaymentPayload = {
      branchId,
      amount: numericAmount,
      ...(receivedAtInput.trim() ? { receivedAt: toDhakaIsoTimestamp(receivedAtInput) } : {}),
    };

    const receipt = await execute(payload, attemptKey);
    if (receipt) {
      setAmountInput('');
      setReceivedAtInput('');
      setAttemptKey(createAttemptKey());
      await onPaymentRecorded(receipt);
    }
  }

  return (
    <form onSubmit={(e) => void handleSubmit(e)} className="card" noValidate>
      <h3>Take Payment (টাকা নাও)</h3>
      <p className="muted">
        Remaining due: <strong>{formatTaka(due)}</strong>. Optional payment time is recorded in
        Bangladesh Time (Asia/Dhaka, UTC+6) and cannot be in the future.
      </p>

      {due <= 0 ? (
        <div role="status" className="alert-success">
          This student has zero remaining due. No further payment can be collected.
        </div>
      ) : (
        <>
          <div className="form-grid">
            <div className="form-field">
              <label htmlFor="payment-branch">Collecting Branch *</label>
              <select
                id="payment-branch"
                value={branchId}
                onChange={(e) => {
                  setBranchId(e.target.value);
                  setAttemptKey(createAttemptKey());
                }}
                disabled={isSubmitting || branches.length === 0}
              >
                {branches.length === 0 ? (
                  <option value="">No branches available</option>
                ) : (
                  branches.map((b) => (
                    <option key={b.id} value={b.id}>
                      [{b.code}] {b.name}
                    </option>
                  ))
                )}
              </select>
            </div>

            <div className="form-field">
              <label htmlFor="payment-amount">Amount (BDT) *</label>
              <input
                id="payment-amount"
                type="text"
                inputMode="numeric"
                value={amountInput}
                onChange={(e) => handleAmountChange(e.target.value)}
                placeholder={`Up to ${due}`}
                disabled={isSubmitting}
              />
            </div>

            <div className="form-field">
              <label htmlFor="payment-received-at">Payment Time (Optional, Asia/Dhaka)</label>
              <input
                id="payment-received-at"
                type="datetime-local"
                value={receivedAtInput}
                onChange={(e) => handleReceivedAtChange(e.target.value)}
                disabled={isSubmitting}
              />
            </div>
          </div>

          <ErrorAlert message={validationError ?? apiError} />

          <div className="form-actions">
            <button type="submit" className="btn-primary" disabled={isSubmitting}>
              {isSubmitting ? 'Processing Payment...' : 'টাকা নাও (Record Payment)'}
            </button>
          </div>
        </>
      )}
    </form>
  );
}
