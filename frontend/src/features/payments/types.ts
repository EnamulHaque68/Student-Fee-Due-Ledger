import type { AdmittedCourseBreakdown } from '../admission/types';

export interface StudentPaymentReversal {
  id: string;
  reason: string;
  reversedAt: string;
}

export interface StudentPaymentItem {
  id: string;
  branchId: string;
  branchCode: string;
  branchName: string;
  receiptNumber: string;
  amount: number;
  receivedAt: string;
  isReversed: boolean;
  reversal: StudentPaymentReversal | null;
}

export interface StudentDetails {
  id: string;
  name: string;
  mobile: string;
  branchId: string;
  branchName: string;
  programId: string;
  programName: string;
  discountPercent: number;
  totalFee: number;
  totalDiscount: number;
  totalPayable: number;
  totalPaid: number;
  due: number;
  admittedAt: string;
  courses: AdmittedCourseBreakdown[];
  payments: StudentPaymentItem[];
}

export interface RecordPaymentPayload {
  branchId: string;
  amount: number;
  receivedAt?: string;
}

export interface PaymentReceipt {
  id: string;
  studentId: string;
  studentName: string;
  branchId: string;
  branchCode: string;
  branchName: string;
  receiptNumber: string;
  amount: number;
  receivedAt: string;
  receivedAtDhakaDate: string;
  totalPayable: number;
  totalPaid: number;
  dueAfterPayment: number;
  instituteName: string;
}

export interface ReversePaymentPayload {
  reason: string;
}

export interface PaymentReversalResult {
  id: string;
  paymentId: string;
  studentId: string;
  branchId: string;
  branchCode: string;
  branchName: string;
  receiptNumber: string;
  amount: number;
  reason: string;
  reversedAt: string;
  studentDueAfterReversal: number;
}
