import { apiRequest } from '../../services/apiClient';
import type { Course, CreateProgramPayload, Program, UpdateCourseFeePayload } from './types';

export function getPrograms(): Promise<Program[]> {
  return apiRequest<Program[]>('/programs');
}

export function createProgram(payload: CreateProgramPayload): Promise<Program> {
  return apiRequest<Program>('/programs', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function updateCourseFee(
  courseId: string,
  payload: UpdateCourseFeePayload,
): Promise<Course> {
  return apiRequest<Course>(`/courses/${encodeURIComponent(courseId)}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}
