import { apiRequest } from '../../services/apiClient';
import type { AdmitStudentPayload, StudentAdmissionResult } from './types';

export function admitStudent(payload: AdmitStudentPayload): Promise<StudentAdmissionResult> {
  return apiRequest<StudentAdmissionResult>('/students', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}
