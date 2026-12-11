import { apiRequest } from '../../services/apiClient';
import type {
  PaymentReceipt,
  PaymentReversalResult,
  RecordPaymentPayload,
  ReversePaymentPayload,
  StudentDetails,
} from './types';

export function getStudentDetails(studentId: string): Promise<StudentDetails> {
  return apiRequest<StudentDetails>(`/students/${encodeURIComponent(studentId)}`);
}

export function recordPayment(
  studentId: string,
  payload: RecordPaymentPayload,
  idempotencyKey?: string,
): Promise<PaymentReceipt> {
  return apiRequest<PaymentReceipt>(`/students/${encodeURIComponent(studentId)}/payments`, {
    method: 'POST',
    body: JSON.stringify(payload),
    headers: idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : undefined,
  });
}

export function reversePayment(
  paymentId: string,
  payload: ReversePaymentPayload,
): Promise<PaymentReversalResult> {
  return apiRequest<PaymentReversalResult>(`/payments/${encodeURIComponent(paymentId)}/reversal`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}
