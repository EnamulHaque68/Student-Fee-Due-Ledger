import { Receipt } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/card';
import { formatTaka } from '../../utils/currency';
import type { PaymentReceipt } from './types';

interface PaymentReceiptCardProps {
  receipt: PaymentReceipt;
}

export function PaymentReceiptCard({ receipt }: PaymentReceiptCardProps) {
  return (
    <Card
      aria-label="Payment Receipt"
      className="max-w-md border-amber-200 bg-amber-50/80 font-mono text-sm shadow-sm"
    >
      <CardHeader className="border-amber-200/80 pb-3 text-center">
        <div className="text-xs text-amber-700">===============================</div>
        <CardTitle className="flex items-center justify-center gap-2 text-base tracking-wider text-slate-900">
          <Receipt className="h-4 w-4 text-amber-700" aria-hidden="true" />
          PAYMENT RECEIPT
        </CardTitle>
        <div className="text-xs text-amber-700">===============================</div>
      </CardHeader>

      <CardContent className="space-y-3 pt-4">
        <dl className="space-y-2 text-xs">
          <div className="flex justify-between gap-4">
            <dt className="font-semibold text-slate-600">Institute:</dt>
            <dd className="text-right font-semibold text-slate-900">{receipt.instituteName}</dd>
          </div>
          <div className="flex justify-between gap-4">
            <dt className="font-semibold text-slate-600">Receipt No:</dt>
            <dd>
              <code className="rounded bg-amber-100 px-1.5 py-0.5 font-bold text-slate-900">
                {receipt.receiptNumber}
              </code>
            </dd>
          </div>
          <div className="flex justify-between gap-4">
            <dt className="font-semibold text-slate-600">Student:</dt>
            <dd className="text-right font-medium text-slate-900">{receipt.studentName}</dd>
          </div>
          <div className="flex justify-between gap-4">
            <dt className="font-semibold text-slate-600">Branch:</dt>
            <dd className="text-right text-slate-900">
              {receipt.branchName} ({receipt.branchCode})
            </dd>
          </div>
          <div className="flex justify-between gap-4">
            <dt className="font-semibold text-slate-600">Payment Date:</dt>
            <dd className="text-right text-slate-900">{receipt.receivedAtDhakaDate}</dd>
          </div>
          <div className="flex justify-between gap-4 border-t border-amber-200 pt-2 text-sm">
            <dt className="font-bold text-slate-900">Amount Paid:</dt>
            <dd className="font-bold text-emerald-700">{formatTaka(receipt.amount)}</dd>
          </div>
        </dl>

        <div className="text-center text-xs text-amber-700">===============================</div>
        <p className="font-sans text-xs text-slate-600">
          Remaining Due After Payment:{' '}
          <strong className="text-slate-900">{formatTaka(receipt.dueAfterPayment)}</strong>
        </p>
      </CardContent>
    </Card>
  );
}
