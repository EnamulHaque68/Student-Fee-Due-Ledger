export interface DailyCollectionPayment {
  paymentId: string;
  receiptNumber: string;
  studentId: string;
  studentName: string;
  studentMobile: string;
  amount: number;
  receivedAt: string;
  isReversed: boolean;
}

export interface DailyCollectionReversal {
  reversalId: string;
  paymentId: string;
  receiptNumber: string;
  studentId: string;
  studentName: string;
  amount: number;
  reason: string;
  originalReceivedAt: string;
  reversedAt: string;
}

export interface DailyCollectionReport {
  branchId: string;
  branchName: string;
  branchCode: string;
  date: string;
  timezone: string;
  grossCollection: number;
  totalReversal: number;
  netCollection: number;
  paymentCount: number;
  reversalCount: number;
  payments: DailyCollectionPayment[];
  reversals: DailyCollectionReversal[];
}
