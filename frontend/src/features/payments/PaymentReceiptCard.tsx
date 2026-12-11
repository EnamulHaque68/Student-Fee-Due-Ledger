import { formatTaka } from '../../utils/currency';
import type { PaymentReceipt } from './types';

interface PaymentReceiptCardProps {
  receipt: PaymentReceipt;
}

export function PaymentReceiptCard({ receipt }: PaymentReceiptCardProps) {
  return (
    <section className="card receipt-card" aria-label="Payment Receipt">
      <div className="receipt-header">
        <div>===============================</div>
        <h3>PAYMENT RECEIPT</h3>
        <div>===============================</div>
      </div>

      <dl className="receipt-lines">
        <div>
          <dt>Institute:</dt>
          <dd>{receipt.instituteName}</dd>
        </div>
        <div>
          <dt>Receipt No:</dt>
          <dd>
            <code>{receipt.receiptNumber}</code>
          </dd>
        </div>
        <div>
          <dt>Student:</dt>
          <dd>{receipt.studentName}</dd>
        </div>
        <div>
          <dt>Branch:</dt>
          <dd>
            {receipt.branchName} ({receipt.branchCode})
          </dd>
        </div>
        <div>
          <dt>Payment Date:</dt>
          <dd>{receipt.receivedAtDhakaDate}</dd>
        </div>
        <div>
          <dt>Amount Paid:</dt>
          <dd>
            <strong>{formatTaka(receipt.amount)}</strong>
          </dd>
        </div>
      </dl>

      <div className="receipt-footer">===============================</div>
      <p className="muted">
        Remaining Due After Payment: <strong>{formatTaka(receipt.dueAfterPayment)}</strong>
      </p>
    </section>
  );
}
