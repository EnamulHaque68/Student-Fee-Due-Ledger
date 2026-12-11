import { apiRequest } from '../../services/apiClient';
import type { Branch, CreateBranchPayload } from './types';

export function getBranches(): Promise<Branch[]> {
  return apiRequest<Branch[]>('/branches');
}

export function createBranch(payload: CreateBranchPayload): Promise<Branch> {
  return apiRequest<Branch>('/branches', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}
