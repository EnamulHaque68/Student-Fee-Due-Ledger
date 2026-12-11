import { useState, type FormEvent } from 'react';
import { ErrorAlert } from '../../components/ErrorAlert';
import { useAsyncAction } from '../../hooks/useAsyncAction';
import { formatTaka } from '../../utils/currency';
import { reversePayment } from './paymentsApi';
import type { PaymentReversalResult, StudentPaymentItem } from './types';

interface ReversalModalProps {
  payment: StudentPaymentItem;
  onClose: () => void;
  onReversed: (result: PaymentReversalResult) => Promise<void> | void;
}

export function ReversalModal({ payment, onClose, onReversed }: ReversalModalProps) {
  const [reason, setReason] = useState('');
  const [validationError, setValidationError] = useState<string | null>(null);

  const {
    execute,
    isSubmitting,
    error: apiError,
    clearError,
  } = useAsyncAction(async (trimmedReason: string) =>
    reversePayment(payment.id, { reason: trimmedReason }),
  );

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setValidationError(null);
    clearError();

    const trimmedReason = reason.trim();
    if (!trimmedReason) {
      setValidationError('Reversal reason is required.');
      return;
    }

    if (trimmedReason.length > 500) {
      setValidationError('Reversal reason must not exceed 500 characters.');
      return;
    }

    const result = await execute(trimmedReason);
    if (result) {
      await onReversed(result);
    }
  }

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="reversal-title"
    >
      <div className="modal-card">
        <h3 id="reversal-title">Reverse Payment</h3>

        <div className="reversal-summary">
          <div>
            <strong>Payment Receipt:</strong> <code>{payment.receiptNumber}</code>
          </div>
          <div>
            <strong>Original Amount:</strong> <strong>{formatTaka(payment.amount)}</strong>
          </div>
          <div>
            <strong>Original Branch:</strong> [{payment.branchCode}] {payment.branchName}
          </div>
        </div>

        <p className="muted">
          Original payment and receipt number remain permanently in audit history; reversing
          restores {formatTaka(payment.amount)} back to student due.
        </p>

        <form onSubmit={(e) => void handleSubmit(e)} noValidate>
          <div className="form-field">
            <label htmlFor="reversal-reason">Reversal Reason *</label>
            <textarea
              id="reversal-reason"
              rows={3}
              value={reason}
              onChange={(e) => {
                setReason(e.target.value);
                setValidationError(null);
                clearError();
              }}
              placeholder="e.g., Incorrect payment amount"
              maxLength={500}
              disabled={isSubmitting}
            />
          </div>

          <ErrorAlert message={validationError ?? apiError} />

          <div className="modal-actions">
            <button
              type="button"
              className="btn-secondary"
              onClick={onClose}
              disabled={isSubmitting}
            >
              Cancel
            </button>
            <button type="submit" className="btn-danger" disabled={isSubmitting}>
              {isSubmitting ? 'Reversing...' : 'Confirm Reversal'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
