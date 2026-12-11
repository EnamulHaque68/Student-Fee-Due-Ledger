import { ApiError } from '../types/api';
import type { HealthReport } from '../types/health';
import { getApiBaseUrl } from '../utils/env';

export async function fetchSystemHealth(): Promise<HealthReport> {
  const url = `${getApiBaseUrl()}/health`;

  let response: Response;
  try {
    response = await fetch(url);
  } catch {
    throw new ApiError(
      'Cannot connect to backend server at configured VITE_API_BASE_URL.',
      0,
      'NETWORK_ERROR',
    );
  }

  const contentType = response.headers.get('content-type') ?? '';
  if (!contentType.includes('application/json')) {
    throw new ApiError(`Unexpected response (${response.status}) from /health.`, response.status);
  }

  // Note: /health returns HTTP 503 with full JSON report if a dependency (e.g., Redis/PostgreSQL) is unhealthy.
  return (await response.json()) as HealthReport;
}
