import { useEffect, useState, type FormEvent } from 'react';
import { AlertTriangle, CheckCircle2, Wallet } from 'lucide-react';
import { ErrorAlert } from '../../components/ErrorAlert';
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

  const trimmedAmount = amountInput.trim();
  const parsedAmount = /^\d+$/.test(trimmedAmount) ? Number(trimmedAmount) : 0;
  const exceedsDueWarning =
    due > 0 && parsedAmount > due
      ? `Warning: Entered amount (${formatTaka(parsedAmount)}) exceeds remaining due (${formatTaka(due)}). Overpayment is rejected by the ledger.`
      : null;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Wallet className="h-4 w-4 text-blue-600" aria-hidden="true" />
          Take Payment (টাকা নাও)
        </CardTitle>
        <CardDescription>
          Remaining due: <strong className="text-slate-900">{formatTaka(due)}</strong>. Optional
          payment time uses Bangladesh Time (Asia/Dhaka, UTC+6) and cannot be in the future.
        </CardDescription>
      </CardHeader>

      <CardContent>
        {due <= 0 ? (
          <div
            role="status"
            className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800"
          >
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
            <span>This student has zero remaining due. No further payment can be collected.</span>
          </div>
        ) : (
          <form onSubmit={(e) => void handleSubmit(e)} noValidate className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <div className="space-y-1.5">
                <Label htmlFor="payment-branch">Collecting Branch *</Label>
                <Select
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
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="payment-amount">Amount (BDT) *</Label>
                <Input
                  id="payment-amount"
                  type="text"
                  inputMode="numeric"
                  value={amountInput}
                  onChange={(e) => handleAmountChange(e.target.value)}
                  placeholder={`Up to ${due}`}
                  disabled={isSubmitting}
                />
              </div>

              <div className="space-y-1.5 sm:col-span-2 lg:col-span-1">
                <Label htmlFor="payment-received-at">Payment Time (Optional, Asia/Dhaka)</Label>
                <Input
                  id="payment-received-at"
                  type="datetime-local"
                  value={receivedAtInput}
                  onChange={(e) => handleReceivedAtChange(e.target.value)}
                  disabled={isSubmitting}
                />
              </div>
            </div>

            {exceedsDueWarning && (
              <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-xs font-medium text-amber-800">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                <span>{exceedsDueWarning}</span>
              </div>
            )}

            <ErrorAlert message={validationError ?? apiError} />

            <div>
              <Button type="submit" disabled={isSubmitting}>
                {isSubmitting ? 'Processing Payment...' : 'টাকা নাও (Record Payment)'}
              </Button>
            </div>
          </form>
        )}
      </CardContent>
    </Card>
  );
}
