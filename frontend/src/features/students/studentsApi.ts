import { apiRequest } from '../../services/apiClient';
import type { StudentListItem } from './types';

export function getStudents(search?: string): Promise<StudentListItem[]> {
  const trimmed = search?.trim();
  const query = trimmed ? `?search=${encodeURIComponent(trimmed)}` : '';
  return apiRequest<StudentListItem[]>(`/students${query}`);
}
