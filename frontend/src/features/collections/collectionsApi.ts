import { apiRequest } from '../../services/apiClient';
import type { DailyCollectionReport } from './types';

export function getDailyCollection(branchId: string, date: string): Promise<DailyCollectionReport> {
  return apiRequest<DailyCollectionReport>(
    `/branches/${encodeURIComponent(branchId)}/collections?date=${encodeURIComponent(date)}`,
  );
}
