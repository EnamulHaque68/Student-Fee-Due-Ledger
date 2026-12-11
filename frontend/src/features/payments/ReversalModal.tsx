import { useState, type FormEvent } from 'react';
import { AlertTriangle } from 'lucide-react';
import { ErrorAlert } from '../../components/ErrorAlert';
import { Button } from '../../components/ui/button';
import { Dialog } from '../../components/ui/dialog';
import { Label } from '../../components/ui/label';
import { Textarea } from '../../components/ui/textarea';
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
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !isSubmitting) onClose();
      }}
      titleId="reversal-title"
    >
      <div className="space-y-4">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-red-100 text-red-700">
            <AlertTriangle className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <h3 id="reversal-title" className="text-lg font-bold text-slate-900">
              Reverse Payment
            </h3>
            <p className="text-xs text-slate-500">
              Audit-safe single-use reversal restoring student due.
            </p>
          </div>
        </div>

        <div className="space-y-1.5 rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-sm">
          <div className="flex justify-between">
            <span className="text-slate-500">Payment Receipt:</span>
            <code className="font-bold text-slate-900">{payment.receiptNumber}</code>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-500">Original Amount:</span>
            <strong className="text-red-700">{formatTaka(payment.amount)}</strong>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-500">Original Branch:</span>
            <span className="font-medium text-slate-900">
              [{payment.branchCode}] {payment.branchName}
            </span>
          </div>
        </div>

        <p className="text-xs leading-relaxed text-slate-500">
          Original payment and receipt number remain permanently in audit history; reversing
          restores <strong>{formatTaka(payment.amount)}</strong> back to student due.
        </p>

        <form onSubmit={(e) => void handleSubmit(e)} noValidate className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="reversal-reason">Reversal Reason *</Label>
            <Textarea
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

          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={onClose} disabled={isSubmitting}>
              Cancel
            </Button>
            <Button type="submit" variant="destructive" disabled={isSubmitting}>
              {isSubmitting ? 'Reversing...' : 'Confirm Reversal'}
            </Button>
          </div>
        </form>
      </div>
    </Dialog>
  );
}
